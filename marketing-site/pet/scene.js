/* GENERATED from stash-pet/scene.js (8c3802d27c79c99e). Do not edit. */
"use strict";(()=>{var Ou="160",pr={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},mr={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},Bm=0,qf=1,Hm=2;var Tp=1,Fu=2,ts=3,zi=0,sn=1,vt=2;var Ui=0,Ss=1,Oi=2,Yf=3,Zf=4,Vm=5,er=100,Gm=101,Wm=102,Jf=103,Kf=104,Xm=200,qm=201,Ym=202,Zm=203,Yh=204,Zh=205,Jm=206,Km=207,$m=208,jm=209,Qm=210,eg=211,tg=212,ng=213,ig=214,sg=0,rg=1,og=2,wl=3,ag=4,lg=5,cg=6,hg=7,Ap=0,ug=1,fg=2,ws=0,ku=1,Bu=2,Hu=3,ma=4,dg=5,Vu=6;var Rp=300,Qr=301,eo=302,Jh=303,Kh=304,sc=306,ea=1e3,Mi=1001,$h=1002,Un=1003,$f=1004;var uh=1005;var li=1006,pg=1007;var ta=1008;var Ts=1009,mg=1010,gg=1011,Gu=1012,Cp=1013,bs=1014,Ms=1015,Zn=1016,Pp=1017,Ip=1018,ir=1020,yg=1021,Ei=1023,_g=1024,vg=1025,sr=1026,to=1027,xg=1028,Lp=1029,bg=1030,Dp=1031,Up=1033,fh=33776,dh=33777,ph=33778,mh=33779,jf=35840,Qf=35841,ed=35842,td=35843,Np=36196,nd=37492,id=37496,sd=37808,rd=37809,od=37810,ad=37811,ld=37812,cd=37813,hd=37814,ud=37815,fd=37816,dd=37817,pd=37818,md=37819,gd=37820,yd=37821,gh=36492,_d=36494,vd=36495,Mg=36283,xd=36284,bd=36285,Md=36286;var Tl=2300,Al=2301,yh=2302,Ed=2400,Sd=2401,wd=2402;var zp=3e3,rr=3001,Eg=3200,Sg=3201,Op=0,wg=1,Fn="",Jt="srgb",is="srgb-linear",Wu="display-p3",rc="display-p3-linear",Rl="linear",Dt="srgb",Cl="rec709",Pl="p3";var Rr=7680;var Td=519,Tg=512,Ag=513,Rg=514,Fp=515,Cg=516,Pg=517,Ig=518,Lg=519,jh=35044;var Ad="300 es",Qh=1035,ns=2e3,Il=2001,Fi=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},Mn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Rd=1234567,Zo=Math.PI/180,na=180/Math.PI;function Ni(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(Mn[n&255]+Mn[n>>8&255]+Mn[n>>16&255]+Mn[n>>24&255]+"-"+Mn[e&255]+Mn[e>>8&255]+"-"+Mn[e>>16&15|64]+Mn[e>>24&255]+"-"+Mn[t&63|128]+Mn[t>>8&255]+"-"+Mn[t>>16&255]+Mn[t>>24&255]+Mn[i&255]+Mn[i>>8&255]+Mn[i>>16&255]+Mn[i>>24&255]).toLowerCase()}function en(n,e,t){return Math.max(e,Math.min(t,n))}function Xu(n,e){return(n%e+e)%e}function Dg(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function Ug(n,e,t){return n!==e?(t-n)/(e-n):0}function Jo(n,e,t){return(1-t)*n+t*e}function Ng(n,e,t,i){return Jo(n,e,1-Math.exp(-t*i))}function zg(n,e=1){return e-Math.abs(Xu(n,e*2)-e)}function Og(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function Fg(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function kg(n,e){return n+Math.floor(Math.random()*(e-n+1))}function Bg(n,e){return n+Math.random()*(e-n)}function Hg(n){return n*(.5-Math.random())}function Vg(n){n!==void 0&&(Rd=n);let e=Rd+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function Gg(n){return n*Zo}function Wg(n){return n*na}function eu(n){return(n&n-1)===0&&n!==0}function Xg(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function Ll(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function qg(n,e,t,i,s){let r=Math.cos,o=Math.sin,a=r(t/2),l=o(t/2),c=r((e+i)/2),h=o((e+i)/2),u=r((e-i)/2),f=o((e-i)/2),d=r((i-e)/2),g=o((i-e)/2);switch(s){case"XYX":n.set(a*h,l*u,l*f,a*c);break;case"YZY":n.set(l*f,a*h,l*u,a*c);break;case"ZXZ":n.set(l*u,l*f,a*h,a*c);break;case"XZX":n.set(a*h,l*g,l*d,a*c);break;case"YXY":n.set(l*d,a*h,l*g,a*c);break;case"ZYZ":n.set(l*g,l*d,a*h,a*c);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function Di(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function Ct(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var oc={DEG2RAD:Zo,RAD2DEG:na,generateUUID:Ni,clamp:en,euclideanModulo:Xu,mapLinear:Dg,inverseLerp:Ug,lerp:Jo,damp:Ng,pingpong:zg,smoothstep:Og,smootherstep:Fg,randInt:kg,randFloat:Bg,randFloatSpread:Hg,seededRandom:Vg,degToRad:Gg,radToDeg:Wg,isPowerOfTwo:eu,ceilPowerOfTwo:Xg,floorPowerOfTwo:Ll,setQuaternionFromProperEuler:qg,normalize:Ct,denormalize:Di},j=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(en(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ut=class n{constructor(e,t,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c)}set(e,t,i,s,r,o,a,l,c){let h=this.elements;return h[0]=e,h[1]=s,h[2]=a,h[3]=t,h[4]=r,h[5]=l,h[6]=i,h[7]=o,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],h=i[4],u=i[7],f=i[2],d=i[5],g=i[8],y=s[0],p=s[3],m=s[6],x=s[1],_=s[4],M=s[7],U=s[2],I=s[5],A=s[8];return r[0]=o*y+a*x+l*U,r[3]=o*p+a*_+l*I,r[6]=o*m+a*M+l*A,r[1]=c*y+h*x+u*U,r[4]=c*p+h*_+u*I,r[7]=c*m+h*M+u*A,r[2]=f*y+d*x+g*U,r[5]=f*p+d*_+g*I,r[8]=f*m+d*M+g*A,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8];return t*o*h-t*a*c-i*r*h+i*a*l+s*r*c-s*o*l}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],u=h*o-a*c,f=a*l-h*r,d=c*r-o*l,g=t*u+i*f+s*d;if(g===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/g;return e[0]=u*y,e[1]=(s*c-h*i)*y,e[2]=(a*i-s*o)*y,e[3]=f*y,e[4]=(h*t-s*l)*y,e[5]=(s*r-a*t)*y,e[6]=d*y,e[7]=(i*l-c*t)*y,e[8]=(o*t-i*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+e,-s*c,s*l,-s*(-c*o+l*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(_h.makeScale(e,t)),this}rotate(e){return this.premultiply(_h.makeRotation(-e)),this}translate(e,t){return this.premultiply(_h.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},_h=new ut;function kp(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Dl(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function Yg(){let n=Dl("canvas");return n.style.display="block",n}var Cd={};function Ko(n){n in Cd||(Cd[n]=!0,console.warn(n))}var Pd=new ut().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Id=new ut().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),Ja={[is]:{transfer:Rl,primaries:Cl,toReference:n=>n,fromReference:n=>n},[Jt]:{transfer:Dt,primaries:Cl,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[rc]:{transfer:Rl,primaries:Pl,toReference:n=>n.applyMatrix3(Id),fromReference:n=>n.applyMatrix3(Pd)},[Wu]:{transfer:Dt,primaries:Pl,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Id),fromReference:n=>n.applyMatrix3(Pd).convertLinearToSRGB()}},Zg=new Set([is,rc]),wt={enabled:!0,_workingColorSpace:is,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!Zg.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=Ja[e].toReference,s=Ja[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return Ja[n].primaries},getTransfer:function(n){return n===Fn?Rl:Ja[n].transfer}};function $r(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function vh(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Cr,Ul=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{Cr===void 0&&(Cr=Dl("canvas")),Cr.width=e.width,Cr.height=e.height;let i=Cr.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=Cr}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Dl("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=$r(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor($r(t[i]/255)*255):t[i]=$r(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},Jg=0,Nl=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Jg++}),this.uuid=Ni(),this.data=e,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(xh(s[o].image)):r.push(xh(s[o]))}else r=xh(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function xh(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Ul.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var Kg=0,ci=class n extends Fi{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=Mi,s=Mi,r=li,o=ta,a=Ei,l=Ts,c=n.DEFAULT_ANISOTROPY,h=Fn){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Kg++}),this.uuid=Ni(),this.name="",this.source=new Nl(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new j(0,0),this.repeat=new j(1,1),this.center=new j(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ut,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,typeof h=="string"?this.colorSpace=h:(Ko("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=h===rr?Jt:Fn),this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.needsPMREMUpdate=!1}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Rp)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case ea:e.x=e.x-Math.floor(e.x);break;case Mi:e.x=e.x<0?0:1;break;case $h:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case ea:e.y=e.y-Math.floor(e.y);break;case Mi:e.y=e.y<0?0:1;break;case $h:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}get encoding(){return Ko("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace===Jt?rr:zp}set encoding(e){Ko("THREE.Texture: Property .encoding has been replaced by .colorSpace."),this.colorSpace=e===rr?Jt:Fn}};ci.DEFAULT_IMAGE=null;ci.DEFAULT_MAPPING=Rp;ci.DEFAULT_ANISOTROPY=1;var Ht=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,l=e.elements,c=l[0],h=l[4],u=l[8],f=l[1],d=l[5],g=l[9],y=l[2],p=l[6],m=l[10];if(Math.abs(h-f)<.01&&Math.abs(u-y)<.01&&Math.abs(g-p)<.01){if(Math.abs(h+f)<.1&&Math.abs(u+y)<.1&&Math.abs(g+p)<.1&&Math.abs(c+d+m-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,M=(d+1)/2,U=(m+1)/2,I=(h+f)/4,A=(u+y)/4,F=(g+p)/4;return _>M&&_>U?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=I/i,r=A/i):M>U?M<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(M),i=I/s,r=F/s):U<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(U),i=A/r,s=F/r),this.set(i,s,r,t),this}let x=Math.sqrt((p-g)*(p-g)+(u-y)*(u-y)+(f-h)*(f-h));return Math.abs(x)<.001&&(x=1),this.x=(p-g)/x,this.y=(u-y)/x,this.z=(f-h)/x,this.w=Math.acos((c+d+m-1)/2),this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},tu=class extends Fi{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Ht(0,0,e,t),this.scissorTest=!1,this.viewport=new Ht(0,0,e,t);let s={width:e,height:t,depth:1};i.encoding!==void 0&&(Ko("THREE.WebGLRenderTarget: option.encoding has been replaced by option.colorSpace."),i.colorSpace=i.encoding===rr?Jt:Fn),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:li,depthBuffer:!0,stencilBuffer:!1,depthTexture:null,samples:0},i),this.texture=new ci(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.flipY=!1,this.texture.generateMipmaps=i.generateMipmaps,this.texture.internalFormat=i.internalFormat,this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}setSize(e,t,i=1){(this.width!==e||this.height!==t||this.depth!==i)&&(this.width=e,this.height=t,this.depth=i,this.texture.image.width=e,this.texture.image.height=t,this.texture.image.depth=i,this.dispose()),this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.texture=e.texture.clone(),this.texture.isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new Nl(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},dn=class extends tu{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},zl=class extends ci{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Un,this.minFilter=Un,this.wrapR=Mi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var nu=class extends ci{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Un,this.minFilter=Un,this.wrapR=Mi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var rn=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let l=i[s+0],c=i[s+1],h=i[s+2],u=i[s+3],f=r[o+0],d=r[o+1],g=r[o+2],y=r[o+3];if(a===0){e[t+0]=l,e[t+1]=c,e[t+2]=h,e[t+3]=u;return}if(a===1){e[t+0]=f,e[t+1]=d,e[t+2]=g,e[t+3]=y;return}if(u!==y||l!==f||c!==d||h!==g){let p=1-a,m=l*f+c*d+h*g+u*y,x=m>=0?1:-1,_=1-m*m;if(_>Number.EPSILON){let U=Math.sqrt(_),I=Math.atan2(U,m*x);p=Math.sin(p*I)/U,a=Math.sin(a*I)/U}let M=a*x;if(l=l*p+f*M,c=c*p+d*M,h=h*p+g*M,u=u*p+y*M,p===1-a){let U=1/Math.sqrt(l*l+c*c+h*h+u*u);l*=U,c*=U,h*=U,u*=U}}e[t]=l,e[t+1]=c,e[t+2]=h,e[t+3]=u}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],h=i[s+3],u=r[o],f=r[o+1],d=r[o+2],g=r[o+3];return e[t]=a*g+h*u+l*d-c*f,e[t+1]=l*g+h*f+c*u-a*d,e[t+2]=c*g+h*d+a*f-l*u,e[t+3]=h*g-a*u-l*f-c*d,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,l=Math.sin,c=a(i/2),h=a(s/2),u=a(r/2),f=l(i/2),d=l(s/2),g=l(r/2);switch(o){case"XYZ":this._x=f*h*u+c*d*g,this._y=c*d*u-f*h*g,this._z=c*h*g+f*d*u,this._w=c*h*u-f*d*g;break;case"YXZ":this._x=f*h*u+c*d*g,this._y=c*d*u-f*h*g,this._z=c*h*g-f*d*u,this._w=c*h*u+f*d*g;break;case"ZXY":this._x=f*h*u-c*d*g,this._y=c*d*u+f*h*g,this._z=c*h*g+f*d*u,this._w=c*h*u-f*d*g;break;case"ZYX":this._x=f*h*u-c*d*g,this._y=c*d*u+f*h*g,this._z=c*h*g-f*d*u,this._w=c*h*u+f*d*g;break;case"YZX":this._x=f*h*u+c*d*g,this._y=c*d*u+f*h*g,this._z=c*h*g-f*d*u,this._w=c*h*u-f*d*g;break;case"XZY":this._x=f*h*u-c*d*g,this._y=c*d*u-f*h*g,this._z=c*h*g+f*d*u,this._w=c*h*u+f*d*g;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],l=t[9],c=t[2],h=t[6],u=t[10],f=i+a+u;if(f>0){let d=.5/Math.sqrt(f+1);this._w=.25/d,this._x=(h-l)*d,this._y=(r-c)*d,this._z=(o-s)*d}else if(i>a&&i>u){let d=2*Math.sqrt(1+i-a-u);this._w=(h-l)/d,this._x=.25*d,this._y=(s+o)/d,this._z=(r+c)/d}else if(a>u){let d=2*Math.sqrt(1+a-i-u);this._w=(r-c)/d,this._x=(s+o)/d,this._y=.25*d,this._z=(l+h)/d}else{let d=2*Math.sqrt(1+u-i-a);this._w=(o-s)/d,this._x=(r+c)/d,this._y=(l+h)/d,this._z=.25*d}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(en(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,l=t._y,c=t._z,h=t._w;return this._x=i*h+o*a+s*c-r*l,this._y=s*h+o*l+r*a-i*c,this._z=r*h+o*c+i*l-s*a,this._w=o*h-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let d=1-t;return this._w=d*o+t*this._w,this._x=d*i+t*this._x,this._y=d*s+t*this._y,this._z=d*r+t*this._z,this.normalize(),this}let c=Math.sqrt(l),h=Math.atan2(c,a),u=Math.sin((1-t)*h)/c,f=Math.sin(t*h)/c;return this._w=o*u+this._w*f,this._x=i*u+this._x*f,this._y=s*u+this._y*f,this._z=r*u+this._z*f,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=Math.random(),t=Math.sqrt(1-e),i=Math.sqrt(e),s=2*Math.PI*Math.random(),r=2*Math.PI*Math.random();return this.set(t*Math.cos(s),i*Math.sin(r),i*Math.cos(r),t*Math.sin(s))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},v=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Ld.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Ld.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,l=e.w,c=2*(o*s-a*i),h=2*(a*t-r*s),u=2*(r*i-o*t);return this.x=t+l*c+o*u-a*h,this.y=i+l*h+a*c-r*u,this.z=s+l*u+r*h-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,l=t.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return bh.copy(this).projectOnVector(e),this.sub(bh)}reflect(e){return this.sub(bh.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(en(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=(Math.random()-.5)*2,t=Math.random()*Math.PI*2,i=Math.sqrt(1-e**2);return this.x=i*Math.cos(t),this.y=i*Math.sin(t),this.z=e,this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},bh=new v,Ld=new rn,ki=class{constructor(e=new v(1/0,1/0,1/0),t=new v(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(vi.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(vi.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=vi.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,vi):vi.fromBufferAttribute(r,o),vi.applyMatrix4(e.matrixWorld),this.expandByPoint(vi);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),Ka.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Ka.copy(i.boundingBox)),Ka.applyMatrix4(e.matrixWorld),this.union(Ka)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,vi),vi.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(Bo),$a.subVectors(this.max,Bo),Pr.subVectors(e.a,Bo),Ir.subVectors(e.b,Bo),Lr.subVectors(e.c,Bo),gs.subVectors(Ir,Pr),ys.subVectors(Lr,Ir),Js.subVectors(Pr,Lr);let t=[0,-gs.z,gs.y,0,-ys.z,ys.y,0,-Js.z,Js.y,gs.z,0,-gs.x,ys.z,0,-ys.x,Js.z,0,-Js.x,-gs.y,gs.x,0,-ys.y,ys.x,0,-Js.y,Js.x,0];return!Mh(t,Pr,Ir,Lr,$a)||(t=[1,0,0,0,1,0,0,0,1],!Mh(t,Pr,Ir,Lr,$a))?!1:(ja.crossVectors(gs,ys),t=[ja.x,ja.y,ja.z],Mh(t,Pr,Ir,Lr,$a))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,vi).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(vi).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Ki[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Ki[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Ki[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Ki[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Ki[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Ki[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Ki[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Ki[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Ki),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},Ki=[new v,new v,new v,new v,new v,new v,new v,new v],vi=new v,Ka=new ki,Pr=new v,Ir=new v,Lr=new v,gs=new v,ys=new v,Js=new v,Bo=new v,$a=new v,ja=new v,Ks=new v;function Mh(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){Ks.fromArray(n,r);let a=s.x*Math.abs(Ks.x)+s.y*Math.abs(Ks.y)+s.z*Math.abs(Ks.z),l=e.dot(Ks),c=t.dot(Ks),h=i.dot(Ks);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>a)return!1}return!0}var $g=new ki,Ho=new v,Eh=new v,Rs=class{constructor(e=new v,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):$g.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;Ho.subVectors(e,this.center);let t=Ho.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(Ho,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Eh.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(Ho.copy(e.center).add(Eh)),this.expandByPoint(Ho.copy(e.center).sub(Eh))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},$i=new v,Sh=new v,Qa=new v,_s=new v,wh=new v,el=new v,Th=new v,or=class{constructor(e=new v,t=new v(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,$i)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=$i.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):($i.copy(this.origin).addScaledVector(this.direction,t),$i.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){Sh.copy(e).add(t).multiplyScalar(.5),Qa.copy(t).sub(e).normalize(),_s.copy(this.origin).sub(Sh);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Qa),a=_s.dot(this.direction),l=-_s.dot(Qa),c=_s.lengthSq(),h=Math.abs(1-o*o),u,f,d,g;if(h>0)if(u=o*l-a,f=o*a-l,g=r*h,u>=0)if(f>=-g)if(f<=g){let y=1/h;u*=y,f*=y,d=u*(u+o*f+2*a)+f*(o*u+f+2*l)+c}else f=r,u=Math.max(0,-(o*f+a)),d=-u*u+f*(f+2*l)+c;else f=-r,u=Math.max(0,-(o*f+a)),d=-u*u+f*(f+2*l)+c;else f<=-g?(u=Math.max(0,-(-o*r+a)),f=u>0?-r:Math.min(Math.max(-r,-l),r),d=-u*u+f*(f+2*l)+c):f<=g?(u=0,f=Math.min(Math.max(-r,-l),r),d=f*(f+2*l)+c):(u=Math.max(0,-(o*r+a)),f=u>0?r:Math.min(Math.max(-r,-l),r),d=-u*u+f*(f+2*l)+c);else f=o>0?-r:r,u=Math.max(0,-(o*f+a)),d=-u*u+f*(f+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,u),s&&s.copy(Sh).addScaledVector(Qa,f),d}intersectSphere(e,t){$i.subVectors(e.center,this.origin);let i=$i.dot(this.direction),s=$i.dot($i)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,l,c=1/this.direction.x,h=1/this.direction.y,u=1/this.direction.z,f=this.origin;return c>=0?(i=(e.min.x-f.x)*c,s=(e.max.x-f.x)*c):(i=(e.max.x-f.x)*c,s=(e.min.x-f.x)*c),h>=0?(r=(e.min.y-f.y)*h,o=(e.max.y-f.y)*h):(r=(e.max.y-f.y)*h,o=(e.min.y-f.y)*h),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),u>=0?(a=(e.min.z-f.z)*u,l=(e.max.z-f.z)*u):(a=(e.max.z-f.z)*u,l=(e.min.z-f.z)*u),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,$i)!==null}intersectTriangle(e,t,i,s,r){wh.subVectors(t,e),el.subVectors(i,e),Th.crossVectors(wh,el);let o=this.direction.dot(Th),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;_s.subVectors(this.origin,e);let l=a*this.direction.dot(el.crossVectors(_s,el));if(l<0)return null;let c=a*this.direction.dot(wh.cross(_s));if(c<0||l+c>o)return null;let h=-a*_s.dot(Th);return h<0?null:this.at(h/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},bt=class n{constructor(e,t,i,s,r,o,a,l,c,h,u,f,d,g,y,p){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,l,c,h,u,f,d,g,y,p)}set(e,t,i,s,r,o,a,l,c,h,u,f,d,g,y,p){let m=this.elements;return m[0]=e,m[4]=t,m[8]=i,m[12]=s,m[1]=r,m[5]=o,m[9]=a,m[13]=l,m[2]=c,m[6]=h,m[10]=u,m[14]=f,m[3]=d,m[7]=g,m[11]=y,m[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/Dr.setFromMatrixColumn(e,0).length(),r=1/Dr.setFromMatrixColumn(e,1).length(),o=1/Dr.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),u=Math.sin(r);if(e.order==="XYZ"){let f=o*h,d=o*u,g=a*h,y=a*u;t[0]=l*h,t[4]=-l*u,t[8]=c,t[1]=d+g*c,t[5]=f-y*c,t[9]=-a*l,t[2]=y-f*c,t[6]=g+d*c,t[10]=o*l}else if(e.order==="YXZ"){let f=l*h,d=l*u,g=c*h,y=c*u;t[0]=f+y*a,t[4]=g*a-d,t[8]=o*c,t[1]=o*u,t[5]=o*h,t[9]=-a,t[2]=d*a-g,t[6]=y+f*a,t[10]=o*l}else if(e.order==="ZXY"){let f=l*h,d=l*u,g=c*h,y=c*u;t[0]=f-y*a,t[4]=-o*u,t[8]=g+d*a,t[1]=d+g*a,t[5]=o*h,t[9]=y-f*a,t[2]=-o*c,t[6]=a,t[10]=o*l}else if(e.order==="ZYX"){let f=o*h,d=o*u,g=a*h,y=a*u;t[0]=l*h,t[4]=g*c-d,t[8]=f*c+y,t[1]=l*u,t[5]=y*c+f,t[9]=d*c-g,t[2]=-c,t[6]=a*l,t[10]=o*l}else if(e.order==="YZX"){let f=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=y-f*u,t[8]=g*u+d,t[1]=u,t[5]=o*h,t[9]=-a*h,t[2]=-c*h,t[6]=d*u+g,t[10]=f-y*u}else if(e.order==="XZY"){let f=o*l,d=o*c,g=a*l,y=a*c;t[0]=l*h,t[4]=-u,t[8]=c*h,t[1]=f*u+y,t[5]=o*h,t[9]=d*u-g,t[2]=g*u-d,t[6]=a*h,t[10]=y*u+f}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(jg,e,Qg)}lookAt(e,t,i){let s=this.elements;return Xn.subVectors(e,t),Xn.lengthSq()===0&&(Xn.z=1),Xn.normalize(),vs.crossVectors(i,Xn),vs.lengthSq()===0&&(Math.abs(i.z)===1?Xn.x+=1e-4:Xn.z+=1e-4,Xn.normalize(),vs.crossVectors(i,Xn)),vs.normalize(),tl.crossVectors(Xn,vs),s[0]=vs.x,s[4]=tl.x,s[8]=Xn.x,s[1]=vs.y,s[5]=tl.y,s[9]=Xn.y,s[2]=vs.z,s[6]=tl.z,s[10]=Xn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],h=i[1],u=i[5],f=i[9],d=i[13],g=i[2],y=i[6],p=i[10],m=i[14],x=i[3],_=i[7],M=i[11],U=i[15],I=s[0],A=s[4],F=s[8],S=s[12],b=s[1],D=s[5],L=s[9],V=s[13],T=s[2],N=s[6],H=s[10],q=s[14],Q=s[3],$=s[7],re=s[11],ae=s[15];return r[0]=o*I+a*b+l*T+c*Q,r[4]=o*A+a*D+l*N+c*$,r[8]=o*F+a*L+l*H+c*re,r[12]=o*S+a*V+l*q+c*ae,r[1]=h*I+u*b+f*T+d*Q,r[5]=h*A+u*D+f*N+d*$,r[9]=h*F+u*L+f*H+d*re,r[13]=h*S+u*V+f*q+d*ae,r[2]=g*I+y*b+p*T+m*Q,r[6]=g*A+y*D+p*N+m*$,r[10]=g*F+y*L+p*H+m*re,r[14]=g*S+y*V+p*q+m*ae,r[3]=x*I+_*b+M*T+U*Q,r[7]=x*A+_*D+M*N+U*$,r[11]=x*F+_*L+M*H+U*re,r[15]=x*S+_*V+M*q+U*ae,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],l=e[9],c=e[13],h=e[2],u=e[6],f=e[10],d=e[14],g=e[3],y=e[7],p=e[11],m=e[15];return g*(+r*l*u-s*c*u-r*a*f+i*c*f+s*a*d-i*l*d)+y*(+t*l*d-t*c*f+r*o*f-s*o*d+s*c*h-r*l*h)+p*(+t*c*u-t*a*d-r*o*u+i*o*d+r*a*h-i*c*h)+m*(-s*a*h-t*l*u+t*a*f+s*o*u-i*o*f+i*l*h)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],l=e[6],c=e[7],h=e[8],u=e[9],f=e[10],d=e[11],g=e[12],y=e[13],p=e[14],m=e[15],x=u*p*c-y*f*c+y*l*d-a*p*d-u*l*m+a*f*m,_=g*f*c-h*p*c-g*l*d+o*p*d+h*l*m-o*f*m,M=h*y*c-g*u*c+g*a*d-o*y*d-h*a*m+o*u*m,U=g*u*l-h*y*l-g*a*f+o*y*f+h*a*p-o*u*p,I=t*x+i*_+s*M+r*U;if(I===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let A=1/I;return e[0]=x*A,e[1]=(y*f*r-u*p*r-y*s*d+i*p*d+u*s*m-i*f*m)*A,e[2]=(a*p*r-y*l*r+y*s*c-i*p*c-a*s*m+i*l*m)*A,e[3]=(u*l*r-a*f*r-u*s*c+i*f*c+a*s*d-i*l*d)*A,e[4]=_*A,e[5]=(h*p*r-g*f*r+g*s*d-t*p*d-h*s*m+t*f*m)*A,e[6]=(g*l*r-o*p*r-g*s*c+t*p*c+o*s*m-t*l*m)*A,e[7]=(o*f*r-h*l*r+h*s*c-t*f*c-o*s*d+t*l*d)*A,e[8]=M*A,e[9]=(g*u*r-h*y*r-g*i*d+t*y*d+h*i*m-t*u*m)*A,e[10]=(o*y*r-g*a*r+g*i*c-t*y*c-o*i*m+t*a*m)*A,e[11]=(h*a*r-o*u*r-h*i*c+t*u*c+o*i*d-t*a*d)*A,e[12]=U*A,e[13]=(h*y*s-g*u*s+g*i*f-t*y*f-h*i*p+t*u*p)*A,e[14]=(g*a*s-o*y*s-g*i*l+t*y*l+o*i*p-t*a*p)*A,e[15]=(o*u*s-h*a*s+h*i*l-t*u*l-o*i*f+t*a*f)*A,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,l=e.z,c=r*o,h=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,h*a+i,h*l-s*o,0,c*l-s*a,h*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,l=t._w,c=r+r,h=o+o,u=a+a,f=r*c,d=r*h,g=r*u,y=o*h,p=o*u,m=a*u,x=l*c,_=l*h,M=l*u,U=i.x,I=i.y,A=i.z;return s[0]=(1-(y+m))*U,s[1]=(d+M)*U,s[2]=(g-_)*U,s[3]=0,s[4]=(d-M)*I,s[5]=(1-(f+m))*I,s[6]=(p+x)*I,s[7]=0,s[8]=(g+_)*A,s[9]=(p-x)*A,s[10]=(1-(f+y))*A,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=Dr.set(s[0],s[1],s[2]).length(),o=Dr.set(s[4],s[5],s[6]).length(),a=Dr.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],xi.copy(this);let c=1/r,h=1/o,u=1/a;return xi.elements[0]*=c,xi.elements[1]*=c,xi.elements[2]*=c,xi.elements[4]*=h,xi.elements[5]*=h,xi.elements[6]*=h,xi.elements[8]*=u,xi.elements[9]*=u,xi.elements[10]*=u,t.setFromRotationMatrix(xi),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=ns){let l=this.elements,c=2*r/(t-e),h=2*r/(i-s),u=(t+e)/(t-e),f=(i+s)/(i-s),d,g;if(a===ns)d=-(o+r)/(o-r),g=-2*o*r/(o-r);else if(a===Il)d=-o/(o-r),g=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=u,l[12]=0,l[1]=0,l[5]=h,l[9]=f,l[13]=0,l[2]=0,l[6]=0,l[10]=d,l[14]=g,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=ns){let l=this.elements,c=1/(t-e),h=1/(i-s),u=1/(o-r),f=(t+e)*c,d=(i+s)*h,g,y;if(a===ns)g=(o+r)*u,y=-2*u;else if(a===Il)g=r*u,y=-1*u;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-f,l[1]=0,l[5]=2*h,l[9]=0,l[13]=-d,l[2]=0,l[6]=0,l[10]=y,l[14]=-g,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},Dr=new v,xi=new bt,jg=new v(0,0,0),Qg=new v(1,1,1),vs=new v,tl=new v,Xn=new v,Dd=new bt,Ud=new rn,Ol=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],h=s[9],u=s[2],f=s[6],d=s[10];switch(t){case"XYZ":this._y=Math.asin(en(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-h,d),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(f,c),this._z=0);break;case"YXZ":this._x=Math.asin(-en(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(a,d),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-u,r),this._z=0);break;case"ZXY":this._x=Math.asin(en(f,-1,1)),Math.abs(f)<.9999999?(this._y=Math.atan2(-u,d),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-en(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(f,d),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(en(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-u,r)):(this._x=0,this._y=Math.atan2(a,d));break;case"XZY":this._z=Math.asin(-en(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(f,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-h,d),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Dd.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Dd,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Ud.setFromEuler(this),this.setFromQuaternion(Ud,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Ol.DEFAULT_ORDER="XYZ";var ia=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},ey=0,Nd=new v,Ur=new rn,ji=new bt,nl=new v,Vo=new v,ty=new v,ny=new rn,zd=new v(1,0,0),Od=new v(0,1,0),Fd=new v(0,0,1),iy={type:"added"},sy={type:"removed"},pn=class n extends Fi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:ey++}),this.uuid=Ni(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new v,t=new Ol,i=new rn,s=new v(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new bt},normalMatrix:{value:new ut}}),this.matrix=new bt,this.matrixWorld=new bt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new ia,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Ur.setFromAxisAngle(e,t),this.quaternion.multiply(Ur),this}rotateOnWorldAxis(e,t){return Ur.setFromAxisAngle(e,t),this.quaternion.premultiply(Ur),this}rotateX(e){return this.rotateOnAxis(zd,e)}rotateY(e){return this.rotateOnAxis(Od,e)}rotateZ(e){return this.rotateOnAxis(Fd,e)}translateOnAxis(e,t){return Nd.copy(e).applyQuaternion(this.quaternion),this.position.add(Nd.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(zd,e)}translateY(e){return this.translateOnAxis(Od,e)}translateZ(e){return this.translateOnAxis(Fd,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(ji.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?nl.copy(e):nl.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),Vo.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ji.lookAt(Vo,nl,this.up):ji.lookAt(nl,Vo,this.up),this.quaternion.setFromRotationMatrix(ji),s&&(ji.extractRotation(s.matrixWorld),Ur.setFromRotationMatrix(ji),this.quaternion.premultiply(Ur.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.parent!==null&&e.parent.remove(e),e.parent=this,this.children.push(e),e.dispatchEvent(iy)):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(sy)),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),ji.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),ji.multiply(e.parent.matrixWorld)),e.applyMatrix4(ji),this.add(e),e.updateWorldMatrix(!1,!0),this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Vo,e,ty),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Vo,ny,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++){let r=t[i];(r.matrixWorldAutoUpdate===!0||e===!0)&&r.updateMatrixWorld(e)}}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.matrixWorldAutoUpdate===!0&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++){let a=s[r];a.matrixWorldAutoUpdate===!0&&a.updateWorldMatrix(!1,!0)}}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxGeometryCount=this._maxGeometryCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(e)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let u=l[c];r(e.shapes,u)}else r(e.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(e.materials,this.material[l]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(e.animations,l))}}if(t){let a=o(e.geometries),l=o(e.materials),c=o(e.textures),h=o(e.images),u=o(e.shapes),f=o(e.skeletons),d=o(e.animations),g=o(e.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),h.length>0&&(i.images=h),u.length>0&&(i.shapes=u),f.length>0&&(i.skeletons=f),d.length>0&&(i.animations=d),g.length>0&&(i.nodes=g)}return i.object=s,i;function o(a){let l=[];for(let c in a){let h=a[c];delete h.metadata,l.push(h)}return l}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};pn.DEFAULT_UP=new v(0,1,0);pn.DEFAULT_MATRIX_AUTO_UPDATE=!0;pn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var bi=new v,Qi=new v,Ah=new v,es=new v,Nr=new v,zr=new v,kd=new v,Rh=new v,Ch=new v,Ph=new v,il=!1,nr=class n{constructor(e=new v,t=new v,i=new v){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),bi.subVectors(e,t),s.cross(bi);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){bi.subVectors(s,t),Qi.subVectors(i,t),Ah.subVectors(e,t);let o=bi.dot(bi),a=bi.dot(Qi),l=bi.dot(Ah),c=Qi.dot(Qi),h=Qi.dot(Ah),u=o*c-a*a;if(u===0)return r.set(0,0,0),null;let f=1/u,d=(c*l-a*h)*f,g=(o*h-a*l)*f;return r.set(1-d-g,g,d)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,es)===null?!1:es.x>=0&&es.y>=0&&es.x+es.y<=1}static getUV(e,t,i,s,r,o,a,l){return il===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),il=!0),this.getInterpolation(e,t,i,s,r,o,a,l)}static getInterpolation(e,t,i,s,r,o,a,l){return this.getBarycoord(e,t,i,s,es)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,es.x),l.addScaledVector(o,es.y),l.addScaledVector(a,es.z),l)}static isFrontFacing(e,t,i,s){return bi.subVectors(i,t),Qi.subVectors(e,t),bi.cross(Qi).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return bi.subVectors(this.c,this.b),Qi.subVectors(this.a,this.b),bi.cross(Qi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getUV(e,t,i,s,r){return il===!1&&(console.warn("THREE.Triangle.getUV() has been renamed to THREE.Triangle.getInterpolation()."),il=!0),n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;Nr.subVectors(s,i),zr.subVectors(r,i),Rh.subVectors(e,i);let l=Nr.dot(Rh),c=zr.dot(Rh);if(l<=0&&c<=0)return t.copy(i);Ch.subVectors(e,s);let h=Nr.dot(Ch),u=zr.dot(Ch);if(h>=0&&u<=h)return t.copy(s);let f=l*u-h*c;if(f<=0&&l>=0&&h<=0)return o=l/(l-h),t.copy(i).addScaledVector(Nr,o);Ph.subVectors(e,r);let d=Nr.dot(Ph),g=zr.dot(Ph);if(g>=0&&d<=g)return t.copy(r);let y=d*c-l*g;if(y<=0&&c>=0&&g<=0)return a=c/(c-g),t.copy(i).addScaledVector(zr,a);let p=h*g-d*u;if(p<=0&&u-h>=0&&d-g>=0)return kd.subVectors(r,s),a=(u-h)/(u-h+(d-g)),t.copy(s).addScaledVector(kd,a);let m=1/(p+y+f);return o=y*m,a=f*m,t.copy(i).addScaledVector(Nr,o).addScaledVector(zr,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Bp={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},xs={h:0,s:0,l:0},sl={h:0,s:0,l:0};function Ih(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var ge=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Jt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,wt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=wt.workingColorSpace){return this.r=e,this.g=t,this.b=i,wt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=wt.workingColorSpace){if(e=Xu(e,1),t=en(t,0,1),i=en(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Ih(o,r,e+1/3),this.g=Ih(o,r,e),this.b=Ih(o,r,e-1/3)}return wt.toWorkingColorSpace(this,s),this}setStyle(e,t=Jt){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Jt){let i=Bp[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=$r(e.r),this.g=$r(e.g),this.b=$r(e.b),this}copyLinearToSRGB(e){return this.r=vh(e.r),this.g=vh(e.g),this.b=vh(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Jt){return wt.fromWorkingColorSpace(En.copy(this),e),Math.round(en(En.r*255,0,255))*65536+Math.round(en(En.g*255,0,255))*256+Math.round(en(En.b*255,0,255))}getHexString(e=Jt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=wt.workingColorSpace){wt.fromWorkingColorSpace(En.copy(this),t);let i=En.r,s=En.g,r=En.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,h=(a+o)/2;if(a===o)l=0,c=0;else{let u=o-a;switch(c=h<=.5?u/(o+a):u/(2-o-a),o){case i:l=(s-r)/u+(s<r?6:0);break;case s:l=(r-i)/u+2;break;case r:l=(i-s)/u+4;break}l/=6}return e.h=l,e.s=c,e.l=h,e}getRGB(e,t=wt.workingColorSpace){return wt.fromWorkingColorSpace(En.copy(this),t),e.r=En.r,e.g=En.g,e.b=En.b,e}getStyle(e=Jt){wt.fromWorkingColorSpace(En.copy(this),e);let t=En.r,i=En.g,s=En.b;return e!==Jt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(xs),this.setHSL(xs.h+e,xs.s+t,xs.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(xs),e.getHSL(sl);let i=Jo(xs.h,sl.h,t),s=Jo(xs.s,sl.s,t),r=Jo(xs.l,sl.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},En=new ge;ge.NAMES=Bp;var ry=0,Bi=class extends Fi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:ry++}),this.uuid=Ni(),this.name="",this.type="Material",this.blending=Ss,this.side=zi,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Yh,this.blendDst=Zh,this.blendEquation=er,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new ge(0,0,0),this.blendAlpha=0,this.depthFunc=wl,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Td,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Rr,this.stencilZFail=Rr,this.stencilZPass=Rr,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBuild(){}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Ss&&(i.blending=this.blending),this.side!==zi&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Yh&&(i.blendSrc=this.blendSrc),this.blendDst!==Zh&&(i.blendDst=this.blendDst),this.blendEquation!==er&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==wl&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Td&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Rr&&(i.stencilFail=this.stencilFail),this.stencilZFail!==Rr&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==Rr&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}},tn=class extends Bi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new ge(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.combine=Ap,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var Qt=new v,rl=new j,wn=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=jh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=Ms,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)rl.fromBufferAttribute(this,t),rl.applyMatrix3(e),this.setXY(t,rl.x,rl.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Qt.fromBufferAttribute(this,t),Qt.applyMatrix3(e),this.setXYZ(t,Qt.x,Qt.y,Qt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Qt.fromBufferAttribute(this,t),Qt.applyMatrix4(e),this.setXYZ(t,Qt.x,Qt.y,Qt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Qt.fromBufferAttribute(this,t),Qt.applyNormalMatrix(e),this.setXYZ(t,Qt.x,Qt.y,Qt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Qt.fromBufferAttribute(this,t),Qt.transformDirection(e),this.setXYZ(t,Qt.x,Qt.y,Qt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=Di(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=Ct(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=Di(t,this.array)),t}setX(e,t){return this.normalized&&(t=Ct(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=Di(t,this.array)),t}setY(e,t){return this.normalized&&(t=Ct(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=Di(t,this.array)),t}setZ(e,t){return this.normalized&&(t=Ct(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=Di(t,this.array)),t}setW(e,t){return this.normalized&&(t=Ct(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=Ct(t,this.array),i=Ct(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=Ct(t,this.array),i=Ct(i,this.array),s=Ct(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=Ct(t,this.array),i=Ct(i,this.array),s=Ct(s,this.array),r=Ct(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==jh&&(e.usage=this.usage),e}};var Fl=class extends wn{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var kl=class extends wn{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var et=class extends wn{constructor(e,t,i){super(new Float32Array(e),t,i)}};var oy=0,ai=new bt,Lh=new pn,Or=new v,qn=new ki,Go=new ki,fn=new v,Ft=class n extends Fi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:oy++}),this.uuid=Ni(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(kp(e)?kl:Fl)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ut().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return ai.makeRotationFromQuaternion(e),this.applyMatrix4(ai),this}rotateX(e){return ai.makeRotationX(e),this.applyMatrix4(ai),this}rotateY(e){return ai.makeRotationY(e),this.applyMatrix4(ai),this}rotateZ(e){return ai.makeRotationZ(e),this.applyMatrix4(ai),this}translate(e,t,i){return ai.makeTranslation(e,t,i),this.applyMatrix4(ai),this}scale(e,t,i){return ai.makeScale(e,t,i),this.applyMatrix4(ai),this}lookAt(e){return Lh.lookAt(e),Lh.updateMatrix(),this.applyMatrix4(Lh.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Or).negate(),this.translate(Or.x,Or.y,Or.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new et(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ki);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingBox.set(new v(-1/0,-1/0,-1/0),new v(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];qn.setFromBufferAttribute(r),this.morphTargetsRelative?(fn.addVectors(this.boundingBox.min,qn.min),this.boundingBox.expandByPoint(fn),fn.addVectors(this.boundingBox.max,qn.max),this.boundingBox.expandByPoint(fn)):(this.boundingBox.expandByPoint(qn.min),this.boundingBox.expandByPoint(qn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Rs);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error('THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere. Alternatively set "mesh.frustumCulled" to "false".',this),this.boundingSphere.set(new v,1/0);return}if(e){let i=this.boundingSphere.center;if(qn.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];Go.setFromBufferAttribute(a),this.morphTargetsRelative?(fn.addVectors(qn.min,Go.min),qn.expandByPoint(fn),fn.addVectors(qn.max,Go.max),qn.expandByPoint(fn)):(qn.expandByPoint(Go.min),qn.expandByPoint(Go.max))}qn.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)fn.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(fn));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],l=this.morphTargetsRelative;for(let c=0,h=a.count;c<h;c++)fn.fromBufferAttribute(a,c),l&&(Or.fromBufferAttribute(e,c),fn.add(Or)),s=Math.max(s,i.distanceToSquared(fn))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.array,s=t.position.array,r=t.normal.array,o=t.uv.array,a=s.length/3;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new wn(new Float32Array(4*a),4));let l=this.getAttribute("tangent").array,c=[],h=[];for(let b=0;b<a;b++)c[b]=new v,h[b]=new v;let u=new v,f=new v,d=new v,g=new j,y=new j,p=new j,m=new v,x=new v;function _(b,D,L){u.fromArray(s,b*3),f.fromArray(s,D*3),d.fromArray(s,L*3),g.fromArray(o,b*2),y.fromArray(o,D*2),p.fromArray(o,L*2),f.sub(u),d.sub(u),y.sub(g),p.sub(g);let V=1/(y.x*p.y-p.x*y.y);isFinite(V)&&(m.copy(f).multiplyScalar(p.y).addScaledVector(d,-y.y).multiplyScalar(V),x.copy(d).multiplyScalar(y.x).addScaledVector(f,-p.x).multiplyScalar(V),c[b].add(m),c[D].add(m),c[L].add(m),h[b].add(x),h[D].add(x),h[L].add(x))}let M=this.groups;M.length===0&&(M=[{start:0,count:i.length}]);for(let b=0,D=M.length;b<D;++b){let L=M[b],V=L.start,T=L.count;for(let N=V,H=V+T;N<H;N+=3)_(i[N+0],i[N+1],i[N+2])}let U=new v,I=new v,A=new v,F=new v;function S(b){A.fromArray(r,b*3),F.copy(A);let D=c[b];U.copy(D),U.sub(A.multiplyScalar(A.dot(D))).normalize(),I.crossVectors(F,D);let V=I.dot(h[b])<0?-1:1;l[b*4]=U.x,l[b*4+1]=U.y,l[b*4+2]=U.z,l[b*4+3]=V}for(let b=0,D=M.length;b<D;++b){let L=M[b],V=L.start,T=L.count;for(let N=V,H=V+T;N<H;N+=3)S(i[N+0]),S(i[N+1]),S(i[N+2])}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new wn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let f=0,d=i.count;f<d;f++)i.setXYZ(f,0,0,0);let s=new v,r=new v,o=new v,a=new v,l=new v,c=new v,h=new v,u=new v;if(e)for(let f=0,d=e.count;f<d;f+=3){let g=e.getX(f+0),y=e.getX(f+1),p=e.getX(f+2);s.fromBufferAttribute(t,g),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,p),h.subVectors(o,r),u.subVectors(s,r),h.cross(u),a.fromBufferAttribute(i,g),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,p),a.add(h),l.add(h),c.add(h),i.setXYZ(g,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(p,c.x,c.y,c.z)}else for(let f=0,d=t.count;f<d;f+=3)s.fromBufferAttribute(t,f+0),r.fromBufferAttribute(t,f+1),o.fromBufferAttribute(t,f+2),h.subVectors(o,r),u.subVectors(s,r),h.cross(u),i.setXYZ(f+0,h.x,h.y,h.z),i.setXYZ(f+1,h.x,h.y,h.z),i.setXYZ(f+2,h.x,h.y,h.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)fn.fromBufferAttribute(e,t),fn.normalize(),e.setXYZ(t,fn.x,fn.y,fn.z)}toNonIndexed(){function e(a,l){let c=a.array,h=a.itemSize,u=a.normalized,f=new c.constructor(l.length*h),d=0,g=0;for(let y=0,p=l.length;y<p;y++){a.isInterleavedBufferAttribute?d=l[y]*a.data.stride+a.offset:d=l[y]*h;for(let m=0;m<h;m++)f[g++]=c[d++]}return new wn(f,h,u)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=e(l,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let h=0,u=c.length;h<u;h++){let f=c[h],d=e(f,i);l.push(d)}t.morphAttributes[a]=l}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(e[c]=l[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let l in i){let c=i[l];e.data.attributes[l]=c.toJSON(e.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let u=0,f=c.length;u<f;u++){let d=c[u];h.push(d.toJSON(e.data))}h.length>0&&(s[l]=h,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(t))}let r=e.morphAttributes;for(let c in r){let h=[],u=r[c];for(let f=0,d=u.length;f<d;f++)h.push(u[f].clone(t));this.morphAttributes[c]=h}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,h=o.length;c<h;c++){let u=o[c];this.addGroup(u.start,u.count,u.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=e.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Bd=new bt,$s=new or,ol=new Rs,Hd=new v,Fr=new v,kr=new v,Br=new v,Dh=new v,al=new v,ll=new j,cl=new j,hl=new j,Vd=new v,Gd=new v,Wd=new v,ul=new v,fl=new v,it=class extends pn{constructor(e=new Ft,t=new tn){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){al.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let h=a[l],u=r[l];h!==0&&(Dh.fromBufferAttribute(u,e),o?al.addScaledVector(Dh,h):al.addScaledVector(Dh.sub(t),h))}t.add(al)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),ol.copy(i.boundingSphere),ol.applyMatrix4(r),$s.copy(e.ray).recast(e.near),!(ol.containsPoint($s.origin)===!1&&($s.intersectSphere(ol,Hd)===null||$s.origin.distanceToSquared(Hd)>(e.far-e.near)**2))&&(Bd.copy(r).invert(),$s.copy(e.ray).applyMatrix4(Bd),!(i.boundingBox!==null&&$s.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,$s)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,u=r.attributes.normal,f=r.groups,d=r.drawRange;if(a!==null)if(Array.isArray(o))for(let g=0,y=f.length;g<y;g++){let p=f[g],m=o[p.materialIndex],x=Math.max(p.start,d.start),_=Math.min(a.count,Math.min(p.start+p.count,d.start+d.count));for(let M=x,U=_;M<U;M+=3){let I=a.getX(M),A=a.getX(M+1),F=a.getX(M+2);s=dl(this,m,e,i,c,h,u,I,A,F),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(a.count,d.start+d.count);for(let p=g,m=y;p<m;p+=3){let x=a.getX(p),_=a.getX(p+1),M=a.getX(p+2);s=dl(this,o,e,i,c,h,u,x,_,M),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let g=0,y=f.length;g<y;g++){let p=f[g],m=o[p.materialIndex],x=Math.max(p.start,d.start),_=Math.min(l.count,Math.min(p.start+p.count,d.start+d.count));for(let M=x,U=_;M<U;M+=3){let I=M,A=M+1,F=M+2;s=dl(this,m,e,i,c,h,u,I,A,F),s&&(s.faceIndex=Math.floor(M/3),s.face.materialIndex=p.materialIndex,t.push(s))}}else{let g=Math.max(0,d.start),y=Math.min(l.count,d.start+d.count);for(let p=g,m=y;p<m;p+=3){let x=p,_=p+1,M=p+2;s=dl(this,o,e,i,c,h,u,x,_,M),s&&(s.faceIndex=Math.floor(p/3),t.push(s))}}}};function ay(n,e,t,i,s,r,o,a){let l;if(e.side===sn?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,e.side===zi,a),l===null)return null;fl.copy(a),fl.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(fl);return c<t.near||c>t.far?null:{distance:c,point:fl.clone(),object:n}}function dl(n,e,t,i,s,r,o,a,l,c){n.getVertexPosition(a,Fr),n.getVertexPosition(l,kr),n.getVertexPosition(c,Br);let h=ay(n,e,t,i,Fr,kr,Br,ul);if(h){s&&(ll.fromBufferAttribute(s,a),cl.fromBufferAttribute(s,l),hl.fromBufferAttribute(s,c),h.uv=nr.getInterpolation(ul,Fr,kr,Br,ll,cl,hl,new j)),r&&(ll.fromBufferAttribute(r,a),cl.fromBufferAttribute(r,l),hl.fromBufferAttribute(r,c),h.uv1=nr.getInterpolation(ul,Fr,kr,Br,ll,cl,hl,new j),h.uv2=h.uv1),o&&(Vd.fromBufferAttribute(o,a),Gd.fromBufferAttribute(o,l),Wd.fromBufferAttribute(o,c),h.normal=nr.getInterpolation(ul,Fr,kr,Br,Vd,Gd,Wd,new v),h.normal.dot(i.direction)>0&&h.normal.multiplyScalar(-1));let u={a,b:l,c,normal:new v,materialIndex:0};nr.getNormal(Fr,kr,Br,u.normal),h.face=u}return h}var hi=class n extends Ft{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],h=[],u=[],f=0,d=0;g("z","y","x",-1,-1,i,t,e,o,r,0),g("z","y","x",1,-1,i,t,-e,o,r,1),g("x","z","y",1,1,e,i,t,s,o,2),g("x","z","y",1,-1,e,i,-t,s,o,3),g("x","y","z",1,-1,e,t,i,s,r,4),g("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new et(c,3)),this.setAttribute("normal",new et(h,3)),this.setAttribute("uv",new et(u,2));function g(y,p,m,x,_,M,U,I,A,F,S){let b=M/A,D=U/F,L=M/2,V=U/2,T=I/2,N=A+1,H=F+1,q=0,Q=0,$=new v;for(let re=0;re<H;re++){let ae=re*D-V;for(let pe=0;pe<N;pe++){let Z=pe*b-L;$[y]=Z*x,$[p]=ae*_,$[m]=T,c.push($.x,$.y,$.z),$[y]=0,$[p]=0,$[m]=I>0?1:-1,h.push($.x,$.y,$.z),u.push(pe/A),u.push(1-re/F),q+=1}}for(let re=0;re<F;re++)for(let ae=0;ae<A;ae++){let pe=f+ae+N*re,Z=f+ae+N*(re+1),ie=f+(ae+1)+N*(re+1),Ee=f+(ae+1)+N*re;l.push(pe,Z,Ee),l.push(Z,ie,Ee),Q+=6}a.addGroup(d,Q,S),d+=Q,f+=q}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function no(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function Dn(n){let e={};for(let t=0;t<n.length;t++){let i=no(n[t]);for(let s in i)e[s]=i[s]}return e}function ly(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Hp(n){return n.getRenderTarget()===null?n.outputColorSpace:wt.workingColorSpace}var Is={clone:no,merge:Dn},cy=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,hy=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,nn=class extends Bi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=cy,this.fragmentShader=hy,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={derivatives:!1,fragDepth:!1,drawBuffers:!1,shaderTextureLOD:!1,clipCullDistance:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=no(e.uniforms),this.uniformsGroups=ly(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},Bl=class extends pn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new bt,this.projectionMatrix=new bt,this.projectionMatrixInverse=new bt,this.coordinateSystem=ns}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},Sn=class extends Bl{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=na*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Zo*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return na*2*Math.atan(Math.tan(Zo*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Zo*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,t-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},Hr=-90,Vr=1,iu=class extends pn{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new Sn(Hr,Vr,e,t);s.layers=this.layers,this.add(s);let r=new Sn(Hr,Vr,e,t);r.layers=this.layers,this.add(r);let o=new Sn(Hr,Vr,e,t);o.layers=this.layers,this.add(o);let a=new Sn(Hr,Vr,e,t);a.layers=this.layers,this.add(a);let l=new Sn(Hr,Vr,e,t);l.layers=this.layers,this.add(l);let c=new Sn(Hr,Vr,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,l]=t;for(let c of t)this.remove(c);if(e===ns)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(e===Il)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,h]=this.children,u=e.getRenderTarget(),f=e.getActiveCubeFace(),d=e.getActiveMipmapLevel(),g=e.xr.enabled;e.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,l),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,h),e.setRenderTarget(u,f,d),e.xr.enabled=g,i.texture.needsPMREMUpdate=!0}},Hl=class extends ci{constructor(e,t,i,s,r,o,a,l,c,h){e=e!==void 0?e:[],t=t!==void 0?t:Qr,super(e,t,i,s,r,o,a,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},su=class extends dn{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];t.encoding!==void 0&&(Ko("THREE.WebGLCubeRenderTarget: option.encoding has been replaced by option.colorSpace."),t.colorSpace=t.encoding===rr?Jt:Fn),this.texture=new Hl(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:li}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new hi(5,5,5),r=new nn({name:"CubemapFromEquirect",uniforms:no(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:sn,blending:Ui});r.uniforms.tEquirect.value=t;let o=new it(s,r),a=t.minFilter;return t.minFilter===ta&&(t.minFilter=li),new iu(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},Uh=new v,uy=new v,fy=new ut,Yn=class{constructor(e=new v(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Uh.subVectors(i,t).cross(uy.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(Uh),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||fy.getNormalMatrix(e),s=this.coplanarPoint(Uh).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},js=new Rs,pl=new v,sa=class{constructor(e=new Yn,t=new Yn,i=new Yn,s=new Yn,r=new Yn,o=new Yn){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=ns){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],h=s[5],u=s[6],f=s[7],d=s[8],g=s[9],y=s[10],p=s[11],m=s[12],x=s[13],_=s[14],M=s[15];if(i[0].setComponents(l-r,f-c,p-d,M-m).normalize(),i[1].setComponents(l+r,f+c,p+d,M+m).normalize(),i[2].setComponents(l+o,f+h,p+g,M+x).normalize(),i[3].setComponents(l-o,f-h,p-g,M-x).normalize(),i[4].setComponents(l-a,f-u,p-y,M-_).normalize(),t===ns)i[5].setComponents(l+a,f+u,p+y,M+_).normalize();else if(t===Il)i[5].setComponents(a,u,y,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),js.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),js.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(js)}intersectsSprite(e){return js.center.set(0,0,0),js.radius=.7071067811865476,js.applyMatrix4(e.matrixWorld),this.intersectsSphere(js)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(pl.x=s.normal.x>0?e.max.x:e.min.x,pl.y=s.normal.y>0?e.max.y:e.min.y,pl.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(pl)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function Vp(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function dy(n,e){let t=e.isWebGL2,i=new WeakMap;function s(c,h){let u=c.array,f=c.usage,d=u.byteLength,g=n.createBuffer();n.bindBuffer(h,g),n.bufferData(h,u,f),c.onUploadCallback();let y;if(u instanceof Float32Array)y=n.FLOAT;else if(u instanceof Uint16Array)if(c.isFloat16BufferAttribute)if(t)y=n.HALF_FLOAT;else throw new Error("THREE.WebGLAttributes: Usage of Float16BufferAttribute requires WebGL2.");else y=n.UNSIGNED_SHORT;else if(u instanceof Int16Array)y=n.SHORT;else if(u instanceof Uint32Array)y=n.UNSIGNED_INT;else if(u instanceof Int32Array)y=n.INT;else if(u instanceof Int8Array)y=n.BYTE;else if(u instanceof Uint8Array)y=n.UNSIGNED_BYTE;else if(u instanceof Uint8ClampedArray)y=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+u);return{buffer:g,type:y,bytesPerElement:u.BYTES_PER_ELEMENT,version:c.version,size:d}}function r(c,h,u){let f=h.array,d=h._updateRange,g=h.updateRanges;if(n.bindBuffer(u,c),d.count===-1&&g.length===0&&n.bufferSubData(u,0,f),g.length!==0){for(let y=0,p=g.length;y<p;y++){let m=g[y];t?n.bufferSubData(u,m.start*f.BYTES_PER_ELEMENT,f,m.start,m.count):n.bufferSubData(u,m.start*f.BYTES_PER_ELEMENT,f.subarray(m.start,m.start+m.count))}h.clearUpdateRanges()}d.count!==-1&&(t?n.bufferSubData(u,d.offset*f.BYTES_PER_ELEMENT,f,d.offset,d.count):n.bufferSubData(u,d.offset*f.BYTES_PER_ELEMENT,f.subarray(d.offset,d.offset+d.count)),d.count=-1),h.onUploadCallback()}function o(c){return c.isInterleavedBufferAttribute&&(c=c.data),i.get(c)}function a(c){c.isInterleavedBufferAttribute&&(c=c.data);let h=i.get(c);h&&(n.deleteBuffer(h.buffer),i.delete(c))}function l(c,h){if(c.isGLBufferAttribute){let f=i.get(c);(!f||f.version<c.version)&&i.set(c,{buffer:c.buffer,type:c.type,bytesPerElement:c.elementSize,version:c.version});return}c.isInterleavedBufferAttribute&&(c=c.data);let u=i.get(c);if(u===void 0)i.set(c,s(c,h));else if(u.version<c.version){if(u.size!==c.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");r(u.buffer,c,h),u.version=c.version}}return{get:o,remove:a,update:l}}var Tn=class n extends Ft{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),l=Math.floor(s),c=a+1,h=l+1,u=e/a,f=t/l,d=[],g=[],y=[],p=[];for(let m=0;m<h;m++){let x=m*f-o;for(let _=0;_<c;_++){let M=_*u-r;g.push(M,-x,0),y.push(0,0,1),p.push(_/a),p.push(1-m/l)}}for(let m=0;m<l;m++)for(let x=0;x<a;x++){let _=x+c*m,M=x+c*(m+1),U=x+1+c*(m+1),I=x+1+c*m;d.push(_,M,I),d.push(M,U,I)}this.setIndex(d),this.setAttribute("position",new et(g,3)),this.setAttribute("normal",new et(y,3)),this.setAttribute("uv",new et(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},py=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,my=`#ifdef USE_ALPHAHASH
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
#endif`,gy=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,yy=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,_y=`#ifdef USE_ALPHATEST
	if ( diffuseColor.a < alphaTest ) discard;
#endif`,vy=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,xy=`#ifdef USE_AOMAP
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
#endif`,by=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,My=`#ifdef USE_BATCHING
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
#endif`,Ey=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( batchId );
#endif`,Sy=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,wy=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Ty=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,Ay=`#ifdef USE_IRIDESCENCE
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
#endif`,Ry=`#ifdef USE_BUMPMAP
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
#endif`,Cy=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,Py=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Iy=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Ly=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Dy=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Uy=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,Ny=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	varying vec3 vColor;
#endif`,zy=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif`,Oy=`#define PI 3.141592653589793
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
} // validated`,Fy=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,ky=`vec3 transformedNormal = objectNormal;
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
#endif`,By=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Hy=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Vy=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Gy=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Wy="gl_FragColor = linearToOutputTexel( gl_FragColor );",Xy=`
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
}`,qy=`#ifdef USE_ENVMAP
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
#endif`,Yy=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,Zy=`#ifdef USE_ENVMAP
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
#endif`,Jy=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Ky=`#ifdef USE_ENVMAP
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
#endif`,$y=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,jy=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Qy=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,e1=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,t1=`#ifdef USE_GRADIENTMAP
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
}`,n1=`#ifdef USE_LIGHTMAP
	vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
	vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
	reflectedLight.indirectDiffuse += lightMapIrradiance;
#endif`,i1=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,s1=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,r1=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,o1=`uniform bool receiveShadow;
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
#endif`,a1=`#ifdef USE_ENVMAP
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
#endif`,l1=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,c1=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,h1=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,u1=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,f1=`PhysicalMaterial material;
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
#endif`,d1=`struct PhysicalMaterial {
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
}`,p1=`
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
#endif`,m1=`#if defined( RE_IndirectDiffuse )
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
#endif`,g1=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,y1=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	gl_FragDepthEXT = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,_1=`#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,v1=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		varying float vFragDepth;
		varying float vIsPerspective;
	#else
		uniform float logDepthBufFC;
	#endif
#endif`,x1=`#ifdef USE_LOGDEPTHBUF
	#ifdef USE_LOGDEPTHBUF_EXT
		vFragDepth = 1.0 + gl_Position.w;
		vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
	#else
		if ( isPerspectiveMatrix( projectionMatrix ) ) {
			gl_Position.z = log2( max( EPSILON, gl_Position.w + 1.0 ) ) * logDepthBufFC - 1.0;
			gl_Position.z *= gl_Position.w;
		}
	#endif
#endif`,b1=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,M1=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,E1=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,S1=`#if defined( USE_POINTS_UV )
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
#endif`,w1=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,T1=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,A1=`#if defined( USE_MORPHCOLORS ) && defined( MORPHTARGETS_TEXTURE )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,R1=`#ifdef USE_MORPHNORMALS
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
#endif`,C1=`#ifdef USE_MORPHTARGETS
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
#endif`,P1=`#ifdef USE_MORPHTARGETS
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
#endif`,I1=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,L1=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,D1=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,U1=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,N1=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,z1=`#ifdef USE_NORMALMAP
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
#endif`,O1=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,F1=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,k1=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,B1=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,H1=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,V1=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,G1=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,W1=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,X1=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,q1=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Y1=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Z1=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,J1=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,K1=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,$1=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,j1=`float getShadowMask() {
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
}`,Q1=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,e_=`#ifdef USE_SKINNING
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
#endif`,t_=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,n_=`#ifdef USE_SKINNING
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
#endif`,i_=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,s_=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,r_=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,o_=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,a_=`#ifdef USE_TRANSMISSION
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
#endif`,l_=`#ifdef USE_TRANSMISSION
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
#endif`,c_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,h_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,u_=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,f_=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,d_=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,p_=`uniform sampler2D t2D;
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
}`,m_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,g_=`#ifdef ENVMAP_TYPE_CUBE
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
}`,y_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,__=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,v_=`#include <common>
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
}`,x_=`#if DEPTH_PACKING == 3200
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
}`,b_=`#define DISTANCE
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
}`,M_=`#define DISTANCE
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
}`,E_=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,S_=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,w_=`uniform float scale;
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
}`,T_=`uniform vec3 diffuse;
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
}`,A_=`#include <common>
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
}`,R_=`uniform vec3 diffuse;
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
}`,C_=`#define LAMBERT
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
}`,P_=`#define LAMBERT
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
}`,I_=`#define MATCAP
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
}`,L_=`#define MATCAP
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
}`,D_=`#define NORMAL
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
}`,U_=`#define NORMAL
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
}`,N_=`#define PHONG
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
}`,z_=`#define PHONG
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
}`,O_=`#define STANDARD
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
}`,F_=`#define STANDARD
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
}`,k_=`#define TOON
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
}`,B_=`#define TOON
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
}`,H_=`uniform float size;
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
}`,V_=`uniform vec3 diffuse;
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
}`,G_=`#include <common>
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
}`,W_=`uniform vec3 color;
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
}`,X_=`uniform float rotation;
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
}`,q_=`uniform vec3 diffuse;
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
}`,st={alphahash_fragment:py,alphahash_pars_fragment:my,alphamap_fragment:gy,alphamap_pars_fragment:yy,alphatest_fragment:_y,alphatest_pars_fragment:vy,aomap_fragment:xy,aomap_pars_fragment:by,batching_pars_vertex:My,batching_vertex:Ey,begin_vertex:Sy,beginnormal_vertex:wy,bsdfs:Ty,iridescence_fragment:Ay,bumpmap_pars_fragment:Ry,clipping_planes_fragment:Cy,clipping_planes_pars_fragment:Py,clipping_planes_pars_vertex:Iy,clipping_planes_vertex:Ly,color_fragment:Dy,color_pars_fragment:Uy,color_pars_vertex:Ny,color_vertex:zy,common:Oy,cube_uv_reflection_fragment:Fy,defaultnormal_vertex:ky,displacementmap_pars_vertex:By,displacementmap_vertex:Hy,emissivemap_fragment:Vy,emissivemap_pars_fragment:Gy,colorspace_fragment:Wy,colorspace_pars_fragment:Xy,envmap_fragment:qy,envmap_common_pars_fragment:Yy,envmap_pars_fragment:Zy,envmap_pars_vertex:Jy,envmap_physical_pars_fragment:a1,envmap_vertex:Ky,fog_vertex:$y,fog_pars_vertex:jy,fog_fragment:Qy,fog_pars_fragment:e1,gradientmap_pars_fragment:t1,lightmap_fragment:n1,lightmap_pars_fragment:i1,lights_lambert_fragment:s1,lights_lambert_pars_fragment:r1,lights_pars_begin:o1,lights_toon_fragment:l1,lights_toon_pars_fragment:c1,lights_phong_fragment:h1,lights_phong_pars_fragment:u1,lights_physical_fragment:f1,lights_physical_pars_fragment:d1,lights_fragment_begin:p1,lights_fragment_maps:m1,lights_fragment_end:g1,logdepthbuf_fragment:y1,logdepthbuf_pars_fragment:_1,logdepthbuf_pars_vertex:v1,logdepthbuf_vertex:x1,map_fragment:b1,map_pars_fragment:M1,map_particle_fragment:E1,map_particle_pars_fragment:S1,metalnessmap_fragment:w1,metalnessmap_pars_fragment:T1,morphcolor_vertex:A1,morphnormal_vertex:R1,morphtarget_pars_vertex:C1,morphtarget_vertex:P1,normal_fragment_begin:I1,normal_fragment_maps:L1,normal_pars_fragment:D1,normal_pars_vertex:U1,normal_vertex:N1,normalmap_pars_fragment:z1,clearcoat_normal_fragment_begin:O1,clearcoat_normal_fragment_maps:F1,clearcoat_pars_fragment:k1,iridescence_pars_fragment:B1,opaque_fragment:H1,packing:V1,premultiplied_alpha_fragment:G1,project_vertex:W1,dithering_fragment:X1,dithering_pars_fragment:q1,roughnessmap_fragment:Y1,roughnessmap_pars_fragment:Z1,shadowmap_pars_fragment:J1,shadowmap_pars_vertex:K1,shadowmap_vertex:$1,shadowmask_pars_fragment:j1,skinbase_vertex:Q1,skinning_pars_vertex:e_,skinning_vertex:t_,skinnormal_vertex:n_,specularmap_fragment:i_,specularmap_pars_fragment:s_,tonemapping_fragment:r_,tonemapping_pars_fragment:o_,transmission_fragment:a_,transmission_pars_fragment:l_,uv_pars_fragment:c_,uv_pars_vertex:h_,uv_vertex:u_,worldpos_vertex:f_,background_vert:d_,background_frag:p_,backgroundCube_vert:m_,backgroundCube_frag:g_,cube_vert:y_,cube_frag:__,depth_vert:v_,depth_frag:x_,distanceRGBA_vert:b_,distanceRGBA_frag:M_,equirect_vert:E_,equirect_frag:S_,linedashed_vert:w_,linedashed_frag:T_,meshbasic_vert:A_,meshbasic_frag:R_,meshlambert_vert:C_,meshlambert_frag:P_,meshmatcap_vert:I_,meshmatcap_frag:L_,meshnormal_vert:D_,meshnormal_frag:U_,meshphong_vert:N_,meshphong_frag:z_,meshphysical_vert:O_,meshphysical_frag:F_,meshtoon_vert:k_,meshtoon_frag:B_,points_vert:H_,points_frag:V_,shadow_vert:G_,shadow_frag:W_,sprite_vert:X_,sprite_frag:q_},Se={common:{diffuse:{value:new ge(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ut},alphaMap:{value:null},alphaMapTransform:{value:new ut},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ut}},envmap:{envMap:{value:null},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ut}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ut}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ut},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ut},normalScale:{value:new j(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ut},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ut}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ut}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ut}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new ge(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new ge(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ut},alphaTest:{value:0},uvTransform:{value:new ut}},sprite:{diffuse:{value:new ge(16777215)},opacity:{value:1},center:{value:new j(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ut},alphaMap:{value:null},alphaMapTransform:{value:new ut},alphaTest:{value:0}}},Li={basic:{uniforms:Dn([Se.common,Se.specularmap,Se.envmap,Se.aomap,Se.lightmap,Se.fog]),vertexShader:st.meshbasic_vert,fragmentShader:st.meshbasic_frag},lambert:{uniforms:Dn([Se.common,Se.specularmap,Se.envmap,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.fog,Se.lights,{emissive:{value:new ge(0)}}]),vertexShader:st.meshlambert_vert,fragmentShader:st.meshlambert_frag},phong:{uniforms:Dn([Se.common,Se.specularmap,Se.envmap,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.fog,Se.lights,{emissive:{value:new ge(0)},specular:{value:new ge(1118481)},shininess:{value:30}}]),vertexShader:st.meshphong_vert,fragmentShader:st.meshphong_frag},standard:{uniforms:Dn([Se.common,Se.envmap,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.roughnessmap,Se.metalnessmap,Se.fog,Se.lights,{emissive:{value:new ge(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:st.meshphysical_vert,fragmentShader:st.meshphysical_frag},toon:{uniforms:Dn([Se.common,Se.aomap,Se.lightmap,Se.emissivemap,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.gradientmap,Se.fog,Se.lights,{emissive:{value:new ge(0)}}]),vertexShader:st.meshtoon_vert,fragmentShader:st.meshtoon_frag},matcap:{uniforms:Dn([Se.common,Se.bumpmap,Se.normalmap,Se.displacementmap,Se.fog,{matcap:{value:null}}]),vertexShader:st.meshmatcap_vert,fragmentShader:st.meshmatcap_frag},points:{uniforms:Dn([Se.points,Se.fog]),vertexShader:st.points_vert,fragmentShader:st.points_frag},dashed:{uniforms:Dn([Se.common,Se.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:st.linedashed_vert,fragmentShader:st.linedashed_frag},depth:{uniforms:Dn([Se.common,Se.displacementmap]),vertexShader:st.depth_vert,fragmentShader:st.depth_frag},normal:{uniforms:Dn([Se.common,Se.bumpmap,Se.normalmap,Se.displacementmap,{opacity:{value:1}}]),vertexShader:st.meshnormal_vert,fragmentShader:st.meshnormal_frag},sprite:{uniforms:Dn([Se.sprite,Se.fog]),vertexShader:st.sprite_vert,fragmentShader:st.sprite_frag},background:{uniforms:{uvTransform:{value:new ut},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:st.background_vert,fragmentShader:st.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1}},vertexShader:st.backgroundCube_vert,fragmentShader:st.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:st.cube_vert,fragmentShader:st.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:st.equirect_vert,fragmentShader:st.equirect_frag},distanceRGBA:{uniforms:Dn([Se.common,Se.displacementmap,{referencePosition:{value:new v},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:st.distanceRGBA_vert,fragmentShader:st.distanceRGBA_frag},shadow:{uniforms:Dn([Se.lights,Se.fog,{color:{value:new ge(0)},opacity:{value:1}}]),vertexShader:st.shadow_vert,fragmentShader:st.shadow_frag}};Li.physical={uniforms:Dn([Li.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ut},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ut},clearcoatNormalScale:{value:new j(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ut},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ut},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ut},sheen:{value:0},sheenColor:{value:new ge(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ut},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ut},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ut},transmissionSamplerSize:{value:new j},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ut},attenuationDistance:{value:0},attenuationColor:{value:new ge(0)},specularColor:{value:new ge(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ut},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ut},anisotropyVector:{value:new j},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ut}}]),vertexShader:st.meshphysical_vert,fragmentShader:st.meshphysical_frag};var ml={r:0,b:0,g:0};function Y_(n,e,t,i,s,r,o){let a=new ge(0),l=r===!0?0:1,c,h,u=null,f=0,d=null;function g(p,m){let x=!1,_=m.isScene===!0?m.background:null;_&&_.isTexture&&(_=(m.backgroundBlurriness>0?t:e).get(_)),_===null?y(a,l):_&&_.isColor&&(y(_,1),x=!0);let M=n.xr.getEnvironmentBlendMode();M==="additive"?i.buffers.color.setClear(0,0,0,1,o):M==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||x)&&n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil),_&&(_.isCubeTexture||_.mapping===sc)?(h===void 0&&(h=new it(new hi(1,1,1),new nn({name:"BackgroundCubeMaterial",uniforms:no(Li.backgroundCube.uniforms),vertexShader:Li.backgroundCube.vertexShader,fragmentShader:Li.backgroundCube.fragmentShader,side:sn,depthTest:!1,depthWrite:!1,fog:!1})),h.geometry.deleteAttribute("normal"),h.geometry.deleteAttribute("uv"),h.onBeforeRender=function(U,I,A){this.matrixWorld.copyPosition(A.matrixWorld)},Object.defineProperty(h.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(h)),h.material.uniforms.envMap.value=_,h.material.uniforms.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,h.material.uniforms.backgroundBlurriness.value=m.backgroundBlurriness,h.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,h.material.toneMapped=wt.getTransfer(_.colorSpace)!==Dt,(u!==_||f!==_.version||d!==n.toneMapping)&&(h.material.needsUpdate=!0,u=_,f=_.version,d=n.toneMapping),h.layers.enableAll(),p.unshift(h,h.geometry,h.material,0,0,null)):_&&_.isTexture&&(c===void 0&&(c=new it(new Tn(2,2),new nn({name:"BackgroundMaterial",uniforms:no(Li.background.uniforms),vertexShader:Li.background.vertexShader,fragmentShader:Li.background.fragmentShader,side:zi,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=_,c.material.uniforms.backgroundIntensity.value=m.backgroundIntensity,c.material.toneMapped=wt.getTransfer(_.colorSpace)!==Dt,_.matrixAutoUpdate===!0&&_.updateMatrix(),c.material.uniforms.uvTransform.value.copy(_.matrix),(u!==_||f!==_.version||d!==n.toneMapping)&&(c.material.needsUpdate=!0,u=_,f=_.version,d=n.toneMapping),c.layers.enableAll(),p.unshift(c,c.geometry,c.material,0,0,null))}function y(p,m){p.getRGB(ml,Hp(n)),i.buffers.color.setClear(ml.r,ml.g,ml.b,m,o)}return{getClearColor:function(){return a},setClearColor:function(p,m=1){a.set(p),l=m,y(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(p){l=p,y(a,l)},render:g}}function Z_(n,e,t,i){let s=n.getParameter(n.MAX_VERTEX_ATTRIBS),r=i.isWebGL2?null:e.get("OES_vertex_array_object"),o=i.isWebGL2||r!==null,a={},l=p(null),c=l,h=!1;function u(T,N,H,q,Q){let $=!1;if(o){let re=y(q,H,N);c!==re&&(c=re,d(c.object)),$=m(T,q,H,Q),$&&x(T,q,H,Q)}else{let re=N.wireframe===!0;(c.geometry!==q.id||c.program!==H.id||c.wireframe!==re)&&(c.geometry=q.id,c.program=H.id,c.wireframe=re,$=!0)}Q!==null&&t.update(Q,n.ELEMENT_ARRAY_BUFFER),($||h)&&(h=!1,F(T,N,H,q),Q!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(Q).buffer))}function f(){return i.isWebGL2?n.createVertexArray():r.createVertexArrayOES()}function d(T){return i.isWebGL2?n.bindVertexArray(T):r.bindVertexArrayOES(T)}function g(T){return i.isWebGL2?n.deleteVertexArray(T):r.deleteVertexArrayOES(T)}function y(T,N,H){let q=H.wireframe===!0,Q=a[T.id];Q===void 0&&(Q={},a[T.id]=Q);let $=Q[N.id];$===void 0&&($={},Q[N.id]=$);let re=$[q];return re===void 0&&(re=p(f()),$[q]=re),re}function p(T){let N=[],H=[],q=[];for(let Q=0;Q<s;Q++)N[Q]=0,H[Q]=0,q[Q]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:N,enabledAttributes:H,attributeDivisors:q,object:T,attributes:{},index:null}}function m(T,N,H,q){let Q=c.attributes,$=N.attributes,re=0,ae=H.getAttributes();for(let pe in ae)if(ae[pe].location>=0){let ie=Q[pe],Ee=$[pe];if(Ee===void 0&&(pe==="instanceMatrix"&&T.instanceMatrix&&(Ee=T.instanceMatrix),pe==="instanceColor"&&T.instanceColor&&(Ee=T.instanceColor)),ie===void 0||ie.attribute!==Ee||Ee&&ie.data!==Ee.data)return!0;re++}return c.attributesNum!==re||c.index!==q}function x(T,N,H,q){let Q={},$=N.attributes,re=0,ae=H.getAttributes();for(let pe in ae)if(ae[pe].location>=0){let ie=$[pe];ie===void 0&&(pe==="instanceMatrix"&&T.instanceMatrix&&(ie=T.instanceMatrix),pe==="instanceColor"&&T.instanceColor&&(ie=T.instanceColor));let Ee={};Ee.attribute=ie,ie&&ie.data&&(Ee.data=ie.data),Q[pe]=Ee,re++}c.attributes=Q,c.attributesNum=re,c.index=q}function _(){let T=c.newAttributes;for(let N=0,H=T.length;N<H;N++)T[N]=0}function M(T){U(T,0)}function U(T,N){let H=c.newAttributes,q=c.enabledAttributes,Q=c.attributeDivisors;H[T]=1,q[T]===0&&(n.enableVertexAttribArray(T),q[T]=1),Q[T]!==N&&((i.isWebGL2?n:e.get("ANGLE_instanced_arrays"))[i.isWebGL2?"vertexAttribDivisor":"vertexAttribDivisorANGLE"](T,N),Q[T]=N)}function I(){let T=c.newAttributes,N=c.enabledAttributes;for(let H=0,q=N.length;H<q;H++)N[H]!==T[H]&&(n.disableVertexAttribArray(H),N[H]=0)}function A(T,N,H,q,Q,$,re){re===!0?n.vertexAttribIPointer(T,N,H,Q,$):n.vertexAttribPointer(T,N,H,q,Q,$)}function F(T,N,H,q){if(i.isWebGL2===!1&&(T.isInstancedMesh||q.isInstancedBufferGeometry)&&e.get("ANGLE_instanced_arrays")===null)return;_();let Q=q.attributes,$=H.getAttributes(),re=N.defaultAttributeValues;for(let ae in $){let pe=$[ae];if(pe.location>=0){let Z=Q[ae];if(Z===void 0&&(ae==="instanceMatrix"&&T.instanceMatrix&&(Z=T.instanceMatrix),ae==="instanceColor"&&T.instanceColor&&(Z=T.instanceColor)),Z!==void 0){let ie=Z.normalized,Ee=Z.itemSize,Re=t.get(Z);if(Re===void 0)continue;let Ae=Re.buffer,Xe=Re.type,Ye=Re.bytesPerElement,Le=i.isWebGL2===!0&&(Xe===n.INT||Xe===n.UNSIGNED_INT||Z.gpuType===Cp);if(Z.isInterleavedBufferAttribute){let Ze=Z.data,k=Ze.stride,_e=Z.offset;if(Ze.isInstancedInterleavedBuffer){for(let te=0;te<pe.locationSize;te++)U(pe.location+te,Ze.meshPerAttribute);T.isInstancedMesh!==!0&&q._maxInstanceCount===void 0&&(q._maxInstanceCount=Ze.meshPerAttribute*Ze.count)}else for(let te=0;te<pe.locationSize;te++)M(pe.location+te);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let te=0;te<pe.locationSize;te++)A(pe.location+te,Ee/pe.locationSize,Xe,ie,k*Ye,(_e+Ee/pe.locationSize*te)*Ye,Le)}else{if(Z.isInstancedBufferAttribute){for(let Ze=0;Ze<pe.locationSize;Ze++)U(pe.location+Ze,Z.meshPerAttribute);T.isInstancedMesh!==!0&&q._maxInstanceCount===void 0&&(q._maxInstanceCount=Z.meshPerAttribute*Z.count)}else for(let Ze=0;Ze<pe.locationSize;Ze++)M(pe.location+Ze);n.bindBuffer(n.ARRAY_BUFFER,Ae);for(let Ze=0;Ze<pe.locationSize;Ze++)A(pe.location+Ze,Ee/pe.locationSize,Xe,ie,Ee*Ye,Ee/pe.locationSize*Ze*Ye,Le)}}else if(re!==void 0){let ie=re[ae];if(ie!==void 0)switch(ie.length){case 2:n.vertexAttrib2fv(pe.location,ie);break;case 3:n.vertexAttrib3fv(pe.location,ie);break;case 4:n.vertexAttrib4fv(pe.location,ie);break;default:n.vertexAttrib1fv(pe.location,ie)}}}}I()}function S(){L();for(let T in a){let N=a[T];for(let H in N){let q=N[H];for(let Q in q)g(q[Q].object),delete q[Q];delete N[H]}delete a[T]}}function b(T){if(a[T.id]===void 0)return;let N=a[T.id];for(let H in N){let q=N[H];for(let Q in q)g(q[Q].object),delete q[Q];delete N[H]}delete a[T.id]}function D(T){for(let N in a){let H=a[N];if(H[T.id]===void 0)continue;let q=H[T.id];for(let Q in q)g(q[Q].object),delete q[Q];delete H[T.id]}}function L(){V(),h=!0,c!==l&&(c=l,d(c.object))}function V(){l.geometry=null,l.program=null,l.wireframe=!1}return{setup:u,reset:L,resetDefaultState:V,dispose:S,releaseStatesOfGeometry:b,releaseStatesOfProgram:D,initAttributes:_,enableAttribute:M,disableUnusedAttributes:I}}function J_(n,e,t,i){let s=i.isWebGL2,r;function o(h){r=h}function a(h,u){n.drawArrays(r,h,u),t.update(u,r,1)}function l(h,u,f){if(f===0)return;let d,g;if(s)d=n,g="drawArraysInstanced";else if(d=e.get("ANGLE_instanced_arrays"),g="drawArraysInstancedANGLE",d===null){console.error("THREE.WebGLBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}d[g](r,h,u,f),t.update(u,r,f)}function c(h,u,f){if(f===0)return;let d=e.get("WEBGL_multi_draw");if(d===null)for(let g=0;g<f;g++)this.render(h[g],u[g]);else{d.multiDrawArraysWEBGL(r,h,0,u,0,f);let g=0;for(let y=0;y<f;y++)g+=u[y];t.update(g,r,1)}}this.setMode=o,this.render=a,this.renderInstances=l,this.renderMultiDraw=c}function K_(n,e,t){let i;function s(){if(i!==void 0)return i;if(e.has("EXT_texture_filter_anisotropic")===!0){let A=e.get("EXT_texture_filter_anisotropic");i=n.getParameter(A.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function r(A){if(A==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";A="mediump"}return A==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let o=typeof WebGL2RenderingContext<"u"&&n.constructor.name==="WebGL2RenderingContext",a=t.precision!==void 0?t.precision:"highp",l=r(a);l!==a&&(console.warn("THREE.WebGLRenderer:",a,"not supported, using",l,"instead."),a=l);let c=o||e.has("WEBGL_draw_buffers"),h=t.logarithmicDepthBuffer===!0,u=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),f=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),d=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),y=n.getParameter(n.MAX_VERTEX_ATTRIBS),p=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),m=n.getParameter(n.MAX_VARYING_VECTORS),x=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),_=f>0,M=o||e.has("OES_texture_float"),U=_&&M,I=o?n.getParameter(n.MAX_SAMPLES):0;return{isWebGL2:o,drawBuffers:c,getMaxAnisotropy:s,getMaxPrecision:r,precision:a,logarithmicDepthBuffer:h,maxTextures:u,maxVertexTextures:f,maxTextureSize:d,maxCubemapSize:g,maxAttributes:y,maxVertexUniforms:p,maxVaryings:m,maxFragmentUniforms:x,vertexTextures:_,floatFragmentTextures:M,floatVertexTextures:U,maxSamples:I}}function $_(n){let e=this,t=null,i=0,s=!1,r=!1,o=new Yn,a=new ut,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(u,f){let d=u.length!==0||f||i!==0||s;return s=f,i=u.length,d},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(u,f){t=h(u,f,0)},this.setState=function(u,f,d){let g=u.clippingPlanes,y=u.clipIntersection,p=u.clipShadows,m=n.get(u);if(!s||g===null||g.length===0||r&&!p)r?h(null):c();else{let x=r?0:i,_=x*4,M=m.clippingState||null;l.value=M,M=h(g,f,_,d);for(let U=0;U!==_;++U)M[U]=t[U];m.clippingState=M,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=x}};function c(){l.value!==t&&(l.value=t,l.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function h(u,f,d,g){let y=u!==null?u.length:0,p=null;if(y!==0){if(p=l.value,g!==!0||p===null){let m=d+y*4,x=f.matrixWorldInverse;a.getNormalMatrix(x),(p===null||p.length<m)&&(p=new Float32Array(m));for(let _=0,M=d;_!==y;++_,M+=4)o.copy(u[_]).applyMatrix4(x,a),o.normal.toArray(p,M),p[M+3]=o.constant}l.value=p,l.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,p}}function j_(n){let e=new WeakMap;function t(o,a){return a===Jh?o.mapping=Qr:a===Kh&&(o.mapping=eo),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===Jh||a===Kh)if(e.has(o)){let l=e.get(o).texture;return t(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new su(l.height/2);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=e.get(a);l!==void 0&&(e.delete(a),l.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var io=class extends Bl{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,l=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=h*this.view.offsetY,l=a-h*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},Zr=4,Xd=[.125,.215,.35,.446,.526,.582],tr=20,Nh=new io,qd=new ge,zh=null,Oh=0,Fh=0,Qs=(1+Math.sqrt(5))/2,Gr=1/Qs,Yd=[new v(1,1,1),new v(-1,1,1),new v(1,1,-1),new v(-1,1,-1),new v(0,Qs,Gr),new v(0,Qs,-Gr),new v(Gr,0,Qs),new v(-Gr,0,Qs),new v(Qs,Gr,0),new v(-Qs,Gr,0)],so=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){zh=this._renderer.getRenderTarget(),Oh=this._renderer.getActiveCubeFace(),Fh=this._renderer.getActiveMipmapLevel(),this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Kd(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Jd(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(zh,Oh,Fh),e.scissorTest=!1,gl(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===Qr||e.mapping===eo?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),zh=this._renderer.getRenderTarget(),Oh=this._renderer.getActiveCubeFace(),Fh=this._renderer.getActiveMipmapLevel();let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:li,minFilter:li,generateMipmaps:!1,type:Zn,format:Ei,colorSpace:is,depthBuffer:!1},s=Zd(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Zd(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=Q_(r)),this._blurMaterial=ev(r,e,t)}return s}_compileMaterial(e){let t=new it(this._lodPlanes[0],e);this._renderer.compile(t,Nh)}_sceneToCubeUV(e,t,i,s){let a=new Sn(90,1,t,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],h=this._renderer,u=h.autoClear,f=h.toneMapping;h.getClearColor(qd),h.toneMapping=ws,h.autoClear=!1;let d=new tn({name:"PMREM.Background",side:sn,depthWrite:!1,depthTest:!1}),g=new it(new hi,d),y=!1,p=e.background;p?p.isColor&&(d.color.copy(p),e.background=null,y=!0):(d.color.copy(qd),y=!0);for(let m=0;m<6;m++){let x=m%3;x===0?(a.up.set(0,l[m],0),a.lookAt(c[m],0,0)):x===1?(a.up.set(0,0,l[m]),a.lookAt(0,c[m],0)):(a.up.set(0,l[m],0),a.lookAt(0,0,c[m]));let _=this._cubeSize;gl(s,x*_,m>2?_:0,_,_),h.setRenderTarget(s),y&&h.render(g,a),h.render(e,a)}g.geometry.dispose(),g.material.dispose(),h.toneMapping=f,h.autoClear=u,e.background=p}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===Qr||e.mapping===eo;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Kd()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Jd());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new it(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let l=this._cubeSize;gl(t,0,0,3*l,2*l),i.setRenderTarget(t),i.render(o,Nh)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;for(let s=1;s<this._lodPlanes.length;s++){let r=Math.sqrt(this._sigmas[s]*this._sigmas[s]-this._sigmas[s-1]*this._sigmas[s-1]),o=Yd[(s-1)%Yd.length];this._blur(e,s-1,s,r,o)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let h=3,u=new it(this._lodPlanes[s],c),f=c.uniforms,d=this._sizeLods[i]-1,g=isFinite(r)?Math.PI/(2*d):2*Math.PI/(2*tr-1),y=r/g,p=isFinite(r)?1+Math.floor(h*y):tr;p>tr&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${p} samples when the maximum is set to ${tr}`);let m=[],x=0;for(let A=0;A<tr;++A){let F=A/y,S=Math.exp(-F*F/2);m.push(S),A===0?x+=S:A<p&&(x+=2*S)}for(let A=0;A<m.length;A++)m[A]=m[A]/x;f.envMap.value=e.texture,f.samples.value=p,f.weights.value=m,f.latitudinal.value=o==="latitudinal",a&&(f.poleAxis.value=a);let{_lodMax:_}=this;f.dTheta.value=g,f.mipInt.value=_-i;let M=this._sizeLods[s],U=3*M*(s>_-Zr?s-_+Zr:0),I=4*(this._cubeSize-M);gl(t,U,I,3*M,2*M),l.setRenderTarget(t),l.render(u,Nh)}};function Q_(n){let e=[],t=[],i=[],s=n,r=n-Zr+1+Xd.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let l=1/a;o>n-Zr?l=Xd[o-n+Zr-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),h=-c,u=1+c,f=[h,h,u,h,u,u,h,h,u,u,h,u],d=6,g=6,y=3,p=2,m=1,x=new Float32Array(y*g*d),_=new Float32Array(p*g*d),M=new Float32Array(m*g*d);for(let I=0;I<d;I++){let A=I%3*2/3-1,F=I>2?0:-1,S=[A,F,0,A+2/3,F,0,A+2/3,F+1,0,A,F,0,A+2/3,F+1,0,A,F+1,0];x.set(S,y*g*I),_.set(f,p*g*I);let b=[I,I,I,I,I,I];M.set(b,m*g*I)}let U=new Ft;U.setAttribute("position",new wn(x,y)),U.setAttribute("uv",new wn(_,p)),U.setAttribute("faceIndex",new wn(M,m)),e.push(U),s>Zr&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function Zd(n,e,t){let i=new dn(n,e,t);return i.texture.mapping=sc,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function gl(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function ev(n,e,t){let i=new Float32Array(tr),s=new v(0,1,0);return new nn({name:"SphericalGaussianBlur",defines:{n:tr,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:qu(),fragmentShader:`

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
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function Jd(){return new nn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:qu(),fragmentShader:`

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
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function Kd(){return new nn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:qu(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Ui,depthTest:!1,depthWrite:!1})}function qu(){return`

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
	`}function tv(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===Jh||l===Kh,h=l===Qr||l===eo;if(c||h)if(a.isRenderTargetTexture&&a.needsPMREMUpdate===!0){a.needsPMREMUpdate=!1;let u=e.get(a);return t===null&&(t=new so(n)),u=c?t.fromEquirectangular(a,u):t.fromCubemap(a,u),e.set(a,u),u.texture}else{if(e.has(a))return e.get(a).texture;{let u=a.image;if(c&&u&&u.height>0||h&&u&&s(u)){t===null&&(t=new so(n));let f=c?t.fromEquirectangular(a):t.fromCubemap(a);return e.set(a,f),a.addEventListener("dispose",r),f.texture}else return null}}}return a}function s(a){let l=0,c=6;for(let h=0;h<c;h++)a[h]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=e.get(l);c!==void 0&&(e.delete(l),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function nv(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(i){i.isWebGL2?(t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance")):(t("WEBGL_depth_texture"),t("OES_texture_float"),t("OES_texture_half_float"),t("OES_texture_half_float_linear"),t("OES_standard_derivatives"),t("OES_element_index_uint"),t("OES_vertex_array_object"),t("ANGLE_instanced_arrays")),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture")},get:function(i){let s=t(i);return s===null&&console.warn("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function iv(n,e,t,i){let s={},r=new WeakMap;function o(u){let f=u.target;f.index!==null&&e.remove(f.index);for(let g in f.attributes)e.remove(f.attributes[g]);for(let g in f.morphAttributes){let y=f.morphAttributes[g];for(let p=0,m=y.length;p<m;p++)e.remove(y[p])}f.removeEventListener("dispose",o),delete s[f.id];let d=r.get(f);d&&(e.remove(d),r.delete(f)),i.releaseStatesOfGeometry(f),f.isInstancedBufferGeometry===!0&&delete f._maxInstanceCount,t.memory.geometries--}function a(u,f){return s[f.id]===!0||(f.addEventListener("dispose",o),s[f.id]=!0,t.memory.geometries++),f}function l(u){let f=u.attributes;for(let g in f)e.update(f[g],n.ARRAY_BUFFER);let d=u.morphAttributes;for(let g in d){let y=d[g];for(let p=0,m=y.length;p<m;p++)e.update(y[p],n.ARRAY_BUFFER)}}function c(u){let f=[],d=u.index,g=u.attributes.position,y=0;if(d!==null){let x=d.array;y=d.version;for(let _=0,M=x.length;_<M;_+=3){let U=x[_+0],I=x[_+1],A=x[_+2];f.push(U,I,I,A,A,U)}}else if(g!==void 0){let x=g.array;y=g.version;for(let _=0,M=x.length/3-1;_<M;_+=3){let U=_+0,I=_+1,A=_+2;f.push(U,I,I,A,A,U)}}else return;let p=new(kp(f)?kl:Fl)(f,1);p.version=y;let m=r.get(u);m&&e.remove(m),r.set(u,p)}function h(u){let f=r.get(u);if(f){let d=u.index;d!==null&&f.version<d.version&&c(u)}else c(u);return r.get(u)}return{get:a,update:l,getWireframeAttribute:h}}function sv(n,e,t,i){let s=i.isWebGL2,r;function o(d){r=d}let a,l;function c(d){a=d.type,l=d.bytesPerElement}function h(d,g){n.drawElements(r,g,a,d*l),t.update(g,r,1)}function u(d,g,y){if(y===0)return;let p,m;if(s)p=n,m="drawElementsInstanced";else if(p=e.get("ANGLE_instanced_arrays"),m="drawElementsInstancedANGLE",p===null){console.error("THREE.WebGLIndexedBufferRenderer: using THREE.InstancedBufferGeometry but hardware does not support extension ANGLE_instanced_arrays.");return}p[m](r,g,a,d*l,y),t.update(g,r,y)}function f(d,g,y){if(y===0)return;let p=e.get("WEBGL_multi_draw");if(p===null)for(let m=0;m<y;m++)this.render(d[m]/l,g[m]);else{p.multiDrawElementsWEBGL(r,g,0,a,d,0,y);let m=0;for(let x=0;x<y;x++)m+=g[x];t.update(m,r,1)}}this.setMode=o,this.setIndex=c,this.render=h,this.renderInstances=u,this.renderMultiDraw=f}function rv(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function ov(n,e){return n[0]-e[0]}function av(n,e){return Math.abs(e[1])-Math.abs(n[1])}function lv(n,e,t){let i={},s=new Float32Array(8),r=new WeakMap,o=new Ht,a=[];for(let c=0;c<8;c++)a[c]=[c,0];function l(c,h,u){let f=c.morphTargetInfluences;if(e.isWebGL2===!0){let d=h.morphAttributes.position||h.morphAttributes.normal||h.morphAttributes.color,g=d!==void 0?d.length:0,y=r.get(h);if(y===void 0||y.count!==g){let T=function(){L.dispose(),r.delete(h),h.removeEventListener("dispose",T)};y!==void 0&&y.texture.dispose();let x=h.morphAttributes.position!==void 0,_=h.morphAttributes.normal!==void 0,M=h.morphAttributes.color!==void 0,U=h.morphAttributes.position||[],I=h.morphAttributes.normal||[],A=h.morphAttributes.color||[],F=0;x===!0&&(F=1),_===!0&&(F=2),M===!0&&(F=3);let S=h.attributes.position.count*F,b=1;S>e.maxTextureSize&&(b=Math.ceil(S/e.maxTextureSize),S=e.maxTextureSize);let D=new Float32Array(S*b*4*g),L=new zl(D,S,b,g);L.type=Ms,L.needsUpdate=!0;let V=F*4;for(let N=0;N<g;N++){let H=U[N],q=I[N],Q=A[N],$=S*b*4*N;for(let re=0;re<H.count;re++){let ae=re*V;x===!0&&(o.fromBufferAttribute(H,re),D[$+ae+0]=o.x,D[$+ae+1]=o.y,D[$+ae+2]=o.z,D[$+ae+3]=0),_===!0&&(o.fromBufferAttribute(q,re),D[$+ae+4]=o.x,D[$+ae+5]=o.y,D[$+ae+6]=o.z,D[$+ae+7]=0),M===!0&&(o.fromBufferAttribute(Q,re),D[$+ae+8]=o.x,D[$+ae+9]=o.y,D[$+ae+10]=o.z,D[$+ae+11]=Q.itemSize===4?o.w:1)}}y={count:g,texture:L,size:new j(S,b)},r.set(h,y),h.addEventListener("dispose",T)}let p=0;for(let x=0;x<f.length;x++)p+=f[x];let m=h.morphTargetsRelative?1:1-p;u.getUniforms().setValue(n,"morphTargetBaseInfluence",m),u.getUniforms().setValue(n,"morphTargetInfluences",f),u.getUniforms().setValue(n,"morphTargetsTexture",y.texture,t),u.getUniforms().setValue(n,"morphTargetsTextureSize",y.size)}else{let d=f===void 0?0:f.length,g=i[h.id];if(g===void 0||g.length!==d){g=[];for(let _=0;_<d;_++)g[_]=[_,0];i[h.id]=g}for(let _=0;_<d;_++){let M=g[_];M[0]=_,M[1]=f[_]}g.sort(av);for(let _=0;_<8;_++)_<d&&g[_][1]?(a[_][0]=g[_][0],a[_][1]=g[_][1]):(a[_][0]=Number.MAX_SAFE_INTEGER,a[_][1]=0);a.sort(ov);let y=h.morphAttributes.position,p=h.morphAttributes.normal,m=0;for(let _=0;_<8;_++){let M=a[_],U=M[0],I=M[1];U!==Number.MAX_SAFE_INTEGER&&I?(y&&h.getAttribute("morphTarget"+_)!==y[U]&&h.setAttribute("morphTarget"+_,y[U]),p&&h.getAttribute("morphNormal"+_)!==p[U]&&h.setAttribute("morphNormal"+_,p[U]),s[_]=I,m+=I):(y&&h.hasAttribute("morphTarget"+_)===!0&&h.deleteAttribute("morphTarget"+_),p&&h.hasAttribute("morphNormal"+_)===!0&&h.deleteAttribute("morphNormal"+_),s[_]=0)}let x=h.morphTargetsRelative?1:1-m;u.getUniforms().setValue(n,"morphTargetBaseInfluence",x),u.getUniforms().setValue(n,"morphTargetInfluences",s)}}return{update:l}}function cv(n,e,t,i){let s=new WeakMap;function r(l){let c=i.render.frame,h=l.geometry,u=e.get(l,h);if(s.get(u)!==c&&(e.update(u),s.set(u,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(t.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&t.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let f=l.skeleton;s.get(f)!==c&&(f.update(),s.set(f,c))}return u}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var Vl=class extends ci{constructor(e,t,i,s,r,o,a,l,c,h){if(h=h!==void 0?h:sr,h!==sr&&h!==to)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&h===sr&&(i=bs),i===void 0&&h===to&&(i=ir),super(null,s,r,o,a,l,h,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:Un,this.minFilter=l!==void 0?l:Un,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},Gp=new ci,Wp=new Vl(1,1);Wp.compareFunction=Fp;var Xp=new zl,qp=new nu,Yp=new Hl,$d=[],jd=[],Qd=new Float32Array(16),ep=new Float32Array(9),tp=new Float32Array(4);function ho(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=$d[s];if(r===void 0&&(r=new Float32Array(s),$d[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function on(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function an(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function ac(n,e){let t=jd[e];t===void 0&&(t=new Int32Array(e),jd[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function hv(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function uv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(on(t,e))return;n.uniform2fv(this.addr,e),an(t,e)}}function fv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(on(t,e))return;n.uniform3fv(this.addr,e),an(t,e)}}function dv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(on(t,e))return;n.uniform4fv(this.addr,e),an(t,e)}}function pv(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(on(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),an(t,e)}else{if(on(t,i))return;tp.set(i),n.uniformMatrix2fv(this.addr,!1,tp),an(t,i)}}function mv(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(on(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),an(t,e)}else{if(on(t,i))return;ep.set(i),n.uniformMatrix3fv(this.addr,!1,ep),an(t,i)}}function gv(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(on(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),an(t,e)}else{if(on(t,i))return;Qd.set(i),n.uniformMatrix4fv(this.addr,!1,Qd),an(t,i)}}function yv(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function _v(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(on(t,e))return;n.uniform2iv(this.addr,e),an(t,e)}}function vv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(on(t,e))return;n.uniform3iv(this.addr,e),an(t,e)}}function xv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(on(t,e))return;n.uniform4iv(this.addr,e),an(t,e)}}function bv(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function Mv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(on(t,e))return;n.uniform2uiv(this.addr,e),an(t,e)}}function Ev(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(on(t,e))return;n.uniform3uiv(this.addr,e),an(t,e)}}function Sv(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(on(t,e))return;n.uniform4uiv(this.addr,e),an(t,e)}}function wv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r=this.type===n.SAMPLER_2D_SHADOW?Wp:Gp;t.setTexture2D(e||r,s)}function Tv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||qp,s)}function Av(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||Yp,s)}function Rv(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Xp,s)}function Cv(n){switch(n){case 5126:return hv;case 35664:return uv;case 35665:return fv;case 35666:return dv;case 35674:return pv;case 35675:return mv;case 35676:return gv;case 5124:case 35670:return yv;case 35667:case 35671:return _v;case 35668:case 35672:return vv;case 35669:case 35673:return xv;case 5125:return bv;case 36294:return Mv;case 36295:return Ev;case 36296:return Sv;case 35678:case 36198:case 36298:case 36306:case 35682:return wv;case 35679:case 36299:case 36307:return Tv;case 35680:case 36300:case 36308:case 36293:return Av;case 36289:case 36303:case 36311:case 36292:return Rv}}function Pv(n,e){n.uniform1fv(this.addr,e)}function Iv(n,e){let t=ho(e,this.size,2);n.uniform2fv(this.addr,t)}function Lv(n,e){let t=ho(e,this.size,3);n.uniform3fv(this.addr,t)}function Dv(n,e){let t=ho(e,this.size,4);n.uniform4fv(this.addr,t)}function Uv(n,e){let t=ho(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function Nv(n,e){let t=ho(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function zv(n,e){let t=ho(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function Ov(n,e){n.uniform1iv(this.addr,e)}function Fv(n,e){n.uniform2iv(this.addr,e)}function kv(n,e){n.uniform3iv(this.addr,e)}function Bv(n,e){n.uniform4iv(this.addr,e)}function Hv(n,e){n.uniform1uiv(this.addr,e)}function Vv(n,e){n.uniform2uiv(this.addr,e)}function Gv(n,e){n.uniform3uiv(this.addr,e)}function Wv(n,e){n.uniform4uiv(this.addr,e)}function Xv(n,e,t){let i=this.cache,s=e.length,r=ac(t,s);on(i,r)||(n.uniform1iv(this.addr,r),an(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||Gp,r[o])}function qv(n,e,t){let i=this.cache,s=e.length,r=ac(t,s);on(i,r)||(n.uniform1iv(this.addr,r),an(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||qp,r[o])}function Yv(n,e,t){let i=this.cache,s=e.length,r=ac(t,s);on(i,r)||(n.uniform1iv(this.addr,r),an(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||Yp,r[o])}function Zv(n,e,t){let i=this.cache,s=e.length,r=ac(t,s);on(i,r)||(n.uniform1iv(this.addr,r),an(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||Xp,r[o])}function Jv(n){switch(n){case 5126:return Pv;case 35664:return Iv;case 35665:return Lv;case 35666:return Dv;case 35674:return Uv;case 35675:return Nv;case 35676:return zv;case 5124:case 35670:return Ov;case 35667:case 35671:return Fv;case 35668:case 35672:return kv;case 35669:case 35673:return Bv;case 5125:return Hv;case 36294:return Vv;case 36295:return Gv;case 36296:return Wv;case 35678:case 36198:case 36298:case 36306:case 35682:return Xv;case 35679:case 36299:case 36307:return qv;case 35680:case 36300:case 36308:case 36293:return Yv;case 36289:case 36303:case 36311:case 36292:return Zv}}var ru=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=Cv(t.type)}},ou=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Jv(t.type)}},au=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},kh=/(\w+)(\])?(\[|\.)?/g;function np(n,e){n.seq.push(e),n.map[e.id]=e}function Kv(n,e,t){let i=n.name,s=i.length;for(kh.lastIndex=0;;){let r=kh.exec(i),o=kh.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){np(t,c===void 0?new ru(a,n,e):new ou(a,n,e));break}else{let u=t.map[a];u===void 0&&(u=new au(a),np(t,u)),t=u}}}var jr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);Kv(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(e,l.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function ip(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var $v=37297,jv=0;function Qv(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function ex(n){let e=wt.getPrimaries(wt.workingColorSpace),t=wt.getPrimaries(n),i;switch(e===t?i="":e===Pl&&t===Cl?i="LinearDisplayP3ToLinearSRGB":e===Cl&&t===Pl&&(i="LinearSRGBToLinearDisplayP3"),n){case is:case rc:return[i,"LinearTransferOETF"];case Jt:case Wu:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function sp(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+Qv(n.getShaderSource(e),o)}else return s}function tx(n,e){let t=ex(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function nx(n,e){let t;switch(e){case ku:t="Linear";break;case Bu:t="Reinhard";break;case Hu:t="OptimizedCineon";break;case ma:t="ACESFilmic";break;case Vu:t="AgX";break;case dg:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function ix(n){return[n.extensionDerivatives||n.envMapCubeUVHeight||n.bumpMap||n.normalMapTangentSpace||n.clearcoatNormalMap||n.flatShading||n.shaderID==="physical"?"#extension GL_OES_standard_derivatives : enable":"",(n.extensionFragDepth||n.logarithmicDepthBuffer)&&n.rendererExtensionFragDepth?"#extension GL_EXT_frag_depth : enable":"",n.extensionDrawBuffers&&n.rendererExtensionDrawBuffers?"#extension GL_EXT_draw_buffers : require":"",(n.extensionShaderTextureLOD||n.envMap||n.transmission)&&n.rendererExtensionShaderTextureLod?"#extension GL_EXT_shader_texture_lod : enable":""].filter(Jr).join(`
`)}function sx(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":""].filter(Jr).join(`
`)}function rx(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function ox(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Jr(n){return n!==""}function rp(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function op(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var ax=/^[ \t]*#include +<([\w\d./]+)>/gm;function lu(n){return n.replace(ax,cx)}var lx=new Map([["encodings_fragment","colorspace_fragment"],["encodings_pars_fragment","colorspace_pars_fragment"],["output_fragment","opaque_fragment"]]);function cx(n,e){let t=st[e];if(t===void 0){let i=lx.get(e);if(i!==void 0)t=st[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return lu(t)}var hx=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function ap(n){return n.replace(hx,ux)}function ux(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function lp(n){let e="precision "+n.precision+` float;
precision `+n.precision+" int;";return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function fx(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Tp?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Fu?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===ts&&(e="SHADOWMAP_TYPE_VSM"),e}function dx(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case Qr:case eo:e="ENVMAP_TYPE_CUBE";break;case sc:e="ENVMAP_TYPE_CUBE_UV";break}return e}function px(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case eo:e="ENVMAP_MODE_REFRACTION";break}return e}function mx(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Ap:e="ENVMAP_BLENDING_MULTIPLY";break;case ug:e="ENVMAP_BLENDING_MIX";break;case fg:e="ENVMAP_BLENDING_ADD";break}return e}function gx(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function yx(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,l=fx(t),c=dx(t),h=px(t),u=mx(t),f=gx(t),d=t.isWebGL2?"":ix(t),g=sx(t),y=rx(r),p=s.createProgram(),m,x,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Jr).join(`
`),m.length>0&&(m+=`
`),x=[d,"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y].filter(Jr).join(`
`),x.length>0&&(x+=`
`)):(m=[lp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+h:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors&&t.isWebGL2?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE":"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0&&t.isWebGL2?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#if ( defined( USE_MORPHTARGETS ) && ! defined( MORPHTARGETS_TEXTURE ) )","	attribute vec3 morphTarget0;","	attribute vec3 morphTarget1;","	attribute vec3 morphTarget2;","	attribute vec3 morphTarget3;","	#ifdef USE_MORPHNORMALS","		attribute vec3 morphNormal0;","		attribute vec3 morphNormal1;","		attribute vec3 morphNormal2;","		attribute vec3 morphNormal3;","	#else","		attribute vec3 morphTarget4;","		attribute vec3 morphTarget5;","		attribute vec3 morphTarget6;","		attribute vec3 morphTarget7;","	#endif","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Jr).join(`
`),x=[d,lp(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,y,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+h:"",t.envMap?"#define "+u:"",f?"#define CUBEUV_TEXEL_WIDTH "+f.texelWidth:"",f?"#define CUBEUV_TEXEL_HEIGHT "+f.texelHeight:"",f?"#define CUBEUV_MAX_MIP "+f.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+l:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.useLegacyLights?"#define LEGACY_LIGHTS":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.logarithmicDepthBuffer&&t.rendererExtensionFragDepth?"#define USE_LOGDEPTHBUF_EXT":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==ws?"#define TONE_MAPPING":"",t.toneMapping!==ws?st.tonemapping_pars_fragment:"",t.toneMapping!==ws?nx("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",st.colorspace_pars_fragment,tx("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Jr).join(`
`)),o=lu(o),o=rp(o,t),o=op(o,t),a=lu(a),a=rp(a,t),a=op(a,t),o=ap(o),a=ap(a),t.isWebGL2&&t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,m=[g,"precision mediump sampler2DArray;","#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,x=["precision mediump sampler2DArray;","#define varying in",t.glslVersion===Ad?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Ad?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+x);let M=_+m+o,U=_+x+a,I=ip(s,s.VERTEX_SHADER,M),A=ip(s,s.FRAGMENT_SHADER,U);s.attachShader(p,I),s.attachShader(p,A),t.index0AttributeName!==void 0?s.bindAttribLocation(p,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(p,0,"position"),s.linkProgram(p);function F(L){if(n.debug.checkShaderErrors){let V=s.getProgramInfoLog(p).trim(),T=s.getShaderInfoLog(I).trim(),N=s.getShaderInfoLog(A).trim(),H=!0,q=!0;if(s.getProgramParameter(p,s.LINK_STATUS)===!1)if(H=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,p,I,A);else{let Q=sp(s,I,"vertex"),$=sp(s,A,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(p,s.VALIDATE_STATUS)+`

Program Info Log: `+V+`
`+Q+`
`+$)}else V!==""?console.warn("THREE.WebGLProgram: Program Info Log:",V):(T===""||N==="")&&(q=!1);q&&(L.diagnostics={runnable:H,programLog:V,vertexShader:{log:T,prefix:m},fragmentShader:{log:N,prefix:x}})}s.deleteShader(I),s.deleteShader(A),S=new jr(s,p),b=ox(s,p)}let S;this.getUniforms=function(){return S===void 0&&F(this),S};let b;this.getAttributes=function(){return b===void 0&&F(this),b};let D=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return D===!1&&(D=s.getProgramParameter(p,$v)),D},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(p),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=jv++,this.cacheKey=e,this.usedTimes=1,this.program=p,this.vertexShader=I,this.fragmentShader=A,this}var _x=0,cu=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new hu(e),t.set(e,i)),i}},hu=class{constructor(e){this.id=_x++,this.code=e,this.usedTimes=0}};function vx(n,e,t,i,s,r,o){let a=new ia,l=new cu,c=[],h=s.isWebGL2,u=s.logarithmicDepthBuffer,f=s.vertexTextures,d=s.precision,g={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(S){return S===0?"uv":`uv${S}`}function p(S,b,D,L,V){let T=L.fog,N=V.geometry,H=S.isMeshStandardMaterial?L.environment:null,q=(S.isMeshStandardMaterial?t:e).get(S.envMap||H),Q=q&&q.mapping===sc?q.image.height:null,$=g[S.type];S.precision!==null&&(d=s.getMaxPrecision(S.precision),d!==S.precision&&console.warn("THREE.WebGLProgram.getParameters:",S.precision,"not supported, using",d,"instead."));let re=N.morphAttributes.position||N.morphAttributes.normal||N.morphAttributes.color,ae=re!==void 0?re.length:0,pe=0;N.morphAttributes.position!==void 0&&(pe=1),N.morphAttributes.normal!==void 0&&(pe=2),N.morphAttributes.color!==void 0&&(pe=3);let Z,ie,Ee,Re;if($){let Pn=Li[$];Z=Pn.vertexShader,ie=Pn.fragmentShader}else Z=S.vertexShader,ie=S.fragmentShader,l.update(S),Ee=l.getVertexShaderID(S),Re=l.getFragmentShaderID(S);let Ae=n.getRenderTarget(),Xe=V.isInstancedMesh===!0,Ye=V.isBatchedMesh===!0,Le=!!S.map,Ze=!!S.matcap,k=!!q,_e=!!S.aoMap,te=!!S.lightMap,de=!!S.bumpMap,ne=!!S.normalMap,Ue=!!S.displacementMap,Te=!!S.emissiveMap,C=!!S.metalnessMap,w=!!S.roughnessMap,X=S.anisotropy>0,ue=S.clearcoat>0,le=S.iridescence>0,oe=S.sheen>0,Ie=S.transmission>0,we=X&&!!S.anisotropyMap,Ce=ue&&!!S.clearcoatMap,Fe=ue&&!!S.clearcoatNormalMap,je=ue&&!!S.clearcoatRoughnessMap,ce=le&&!!S.iridescenceMap,lt=le&&!!S.iridescenceThicknessMap,z=oe&&!!S.sheenColorMap,he=oe&&!!S.sheenRoughnessMap,Me=!!S.specularMap,me=!!S.specularColorMap,Ne=!!S.specularIntensityMap,ct=Ie&&!!S.transmissionMap,gt=Ie&&!!S.thicknessMap,ot=!!S.gradientMap,be=!!S.alphaMap,B=S.alphaTest>0,ve=!!S.alphaHash,xe=!!S.extensions,Ge=!!N.attributes.uv1,ze=!!N.attributes.uv2,xt=!!N.attributes.uv3,St=ws;return S.toneMapped&&(Ae===null||Ae.isXRRenderTarget===!0)&&(St=n.toneMapping),{isWebGL2:h,shaderID:$,shaderType:S.type,shaderName:S.name,vertexShader:Z,fragmentShader:ie,defines:S.defines,customVertexShaderID:Ee,customFragmentShaderID:Re,isRawShaderMaterial:S.isRawShaderMaterial===!0,glslVersion:S.glslVersion,precision:d,batching:Ye,instancing:Xe,instancingColor:Xe&&V.instanceColor!==null,supportsVertexTextures:f,outputColorSpace:Ae===null?n.outputColorSpace:Ae.isXRRenderTarget===!0?Ae.texture.colorSpace:is,map:Le,matcap:Ze,envMap:k,envMapMode:k&&q.mapping,envMapCubeUVHeight:Q,aoMap:_e,lightMap:te,bumpMap:de,normalMap:ne,displacementMap:f&&Ue,emissiveMap:Te,normalMapObjectSpace:ne&&S.normalMapType===wg,normalMapTangentSpace:ne&&S.normalMapType===Op,metalnessMap:C,roughnessMap:w,anisotropy:X,anisotropyMap:we,clearcoat:ue,clearcoatMap:Ce,clearcoatNormalMap:Fe,clearcoatRoughnessMap:je,iridescence:le,iridescenceMap:ce,iridescenceThicknessMap:lt,sheen:oe,sheenColorMap:z,sheenRoughnessMap:he,specularMap:Me,specularColorMap:me,specularIntensityMap:Ne,transmission:Ie,transmissionMap:ct,thicknessMap:gt,gradientMap:ot,opaque:S.transparent===!1&&S.blending===Ss,alphaMap:be,alphaTest:B,alphaHash:ve,combine:S.combine,mapUv:Le&&y(S.map.channel),aoMapUv:_e&&y(S.aoMap.channel),lightMapUv:te&&y(S.lightMap.channel),bumpMapUv:de&&y(S.bumpMap.channel),normalMapUv:ne&&y(S.normalMap.channel),displacementMapUv:Ue&&y(S.displacementMap.channel),emissiveMapUv:Te&&y(S.emissiveMap.channel),metalnessMapUv:C&&y(S.metalnessMap.channel),roughnessMapUv:w&&y(S.roughnessMap.channel),anisotropyMapUv:we&&y(S.anisotropyMap.channel),clearcoatMapUv:Ce&&y(S.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&y(S.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:je&&y(S.clearcoatRoughnessMap.channel),iridescenceMapUv:ce&&y(S.iridescenceMap.channel),iridescenceThicknessMapUv:lt&&y(S.iridescenceThicknessMap.channel),sheenColorMapUv:z&&y(S.sheenColorMap.channel),sheenRoughnessMapUv:he&&y(S.sheenRoughnessMap.channel),specularMapUv:Me&&y(S.specularMap.channel),specularColorMapUv:me&&y(S.specularColorMap.channel),specularIntensityMapUv:Ne&&y(S.specularIntensityMap.channel),transmissionMapUv:ct&&y(S.transmissionMap.channel),thicknessMapUv:gt&&y(S.thicknessMap.channel),alphaMapUv:be&&y(S.alphaMap.channel),vertexTangents:!!N.attributes.tangent&&(ne||X),vertexColors:S.vertexColors,vertexAlphas:S.vertexColors===!0&&!!N.attributes.color&&N.attributes.color.itemSize===4,vertexUv1s:Ge,vertexUv2s:ze,vertexUv3s:xt,pointsUvs:V.isPoints===!0&&!!N.attributes.uv&&(Le||be),fog:!!T,useFog:S.fog===!0,fogExp2:T&&T.isFogExp2,flatShading:S.flatShading===!0,sizeAttenuation:S.sizeAttenuation===!0,logarithmicDepthBuffer:u,skinning:V.isSkinnedMesh===!0,morphTargets:N.morphAttributes.position!==void 0,morphNormals:N.morphAttributes.normal!==void 0,morphColors:N.morphAttributes.color!==void 0,morphTargetsCount:ae,morphTextureStride:pe,numDirLights:b.directional.length,numPointLights:b.point.length,numSpotLights:b.spot.length,numSpotLightMaps:b.spotLightMap.length,numRectAreaLights:b.rectArea.length,numHemiLights:b.hemi.length,numDirLightShadows:b.directionalShadowMap.length,numPointLightShadows:b.pointShadowMap.length,numSpotLightShadows:b.spotShadowMap.length,numSpotLightShadowsWithMaps:b.numSpotLightShadowsWithMaps,numLightProbes:b.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:S.dithering,shadowMapEnabled:n.shadowMap.enabled&&D.length>0,shadowMapType:n.shadowMap.type,toneMapping:St,useLegacyLights:n._useLegacyLights,decodeVideoTexture:Le&&S.map.isVideoTexture===!0&&wt.getTransfer(S.map.colorSpace)===Dt,premultipliedAlpha:S.premultipliedAlpha,doubleSided:S.side===vt,flipSided:S.side===sn,useDepthPacking:S.depthPacking>=0,depthPacking:S.depthPacking||0,index0AttributeName:S.index0AttributeName,extensionDerivatives:xe&&S.extensions.derivatives===!0,extensionFragDepth:xe&&S.extensions.fragDepth===!0,extensionDrawBuffers:xe&&S.extensions.drawBuffers===!0,extensionShaderTextureLOD:xe&&S.extensions.shaderTextureLOD===!0,extensionClipCullDistance:xe&&S.extensions.clipCullDistance&&i.has("WEBGL_clip_cull_distance"),rendererExtensionFragDepth:h||i.has("EXT_frag_depth"),rendererExtensionDrawBuffers:h||i.has("WEBGL_draw_buffers"),rendererExtensionShaderTextureLod:h||i.has("EXT_shader_texture_lod"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:S.customProgramCacheKey()}}function m(S){let b=[];if(S.shaderID?b.push(S.shaderID):(b.push(S.customVertexShaderID),b.push(S.customFragmentShaderID)),S.defines!==void 0)for(let D in S.defines)b.push(D),b.push(S.defines[D]);return S.isRawShaderMaterial===!1&&(x(b,S),_(b,S),b.push(n.outputColorSpace)),b.push(S.customProgramCacheKey),b.join()}function x(S,b){S.push(b.precision),S.push(b.outputColorSpace),S.push(b.envMapMode),S.push(b.envMapCubeUVHeight),S.push(b.mapUv),S.push(b.alphaMapUv),S.push(b.lightMapUv),S.push(b.aoMapUv),S.push(b.bumpMapUv),S.push(b.normalMapUv),S.push(b.displacementMapUv),S.push(b.emissiveMapUv),S.push(b.metalnessMapUv),S.push(b.roughnessMapUv),S.push(b.anisotropyMapUv),S.push(b.clearcoatMapUv),S.push(b.clearcoatNormalMapUv),S.push(b.clearcoatRoughnessMapUv),S.push(b.iridescenceMapUv),S.push(b.iridescenceThicknessMapUv),S.push(b.sheenColorMapUv),S.push(b.sheenRoughnessMapUv),S.push(b.specularMapUv),S.push(b.specularColorMapUv),S.push(b.specularIntensityMapUv),S.push(b.transmissionMapUv),S.push(b.thicknessMapUv),S.push(b.combine),S.push(b.fogExp2),S.push(b.sizeAttenuation),S.push(b.morphTargetsCount),S.push(b.morphAttributeCount),S.push(b.numDirLights),S.push(b.numPointLights),S.push(b.numSpotLights),S.push(b.numSpotLightMaps),S.push(b.numHemiLights),S.push(b.numRectAreaLights),S.push(b.numDirLightShadows),S.push(b.numPointLightShadows),S.push(b.numSpotLightShadows),S.push(b.numSpotLightShadowsWithMaps),S.push(b.numLightProbes),S.push(b.shadowMapType),S.push(b.toneMapping),S.push(b.numClippingPlanes),S.push(b.numClipIntersection),S.push(b.depthPacking)}function _(S,b){a.disableAll(),b.isWebGL2&&a.enable(0),b.supportsVertexTextures&&a.enable(1),b.instancing&&a.enable(2),b.instancingColor&&a.enable(3),b.matcap&&a.enable(4),b.envMap&&a.enable(5),b.normalMapObjectSpace&&a.enable(6),b.normalMapTangentSpace&&a.enable(7),b.clearcoat&&a.enable(8),b.iridescence&&a.enable(9),b.alphaTest&&a.enable(10),b.vertexColors&&a.enable(11),b.vertexAlphas&&a.enable(12),b.vertexUv1s&&a.enable(13),b.vertexUv2s&&a.enable(14),b.vertexUv3s&&a.enable(15),b.vertexTangents&&a.enable(16),b.anisotropy&&a.enable(17),b.alphaHash&&a.enable(18),b.batching&&a.enable(19),S.push(a.mask),a.disableAll(),b.fog&&a.enable(0),b.useFog&&a.enable(1),b.flatShading&&a.enable(2),b.logarithmicDepthBuffer&&a.enable(3),b.skinning&&a.enable(4),b.morphTargets&&a.enable(5),b.morphNormals&&a.enable(6),b.morphColors&&a.enable(7),b.premultipliedAlpha&&a.enable(8),b.shadowMapEnabled&&a.enable(9),b.useLegacyLights&&a.enable(10),b.doubleSided&&a.enable(11),b.flipSided&&a.enable(12),b.useDepthPacking&&a.enable(13),b.dithering&&a.enable(14),b.transmission&&a.enable(15),b.sheen&&a.enable(16),b.opaque&&a.enable(17),b.pointsUvs&&a.enable(18),b.decodeVideoTexture&&a.enable(19),S.push(a.mask)}function M(S){let b=g[S.type],D;if(b){let L=Li[b];D=Is.clone(L.uniforms)}else D=S.uniforms;return D}function U(S,b){let D;for(let L=0,V=c.length;L<V;L++){let T=c[L];if(T.cacheKey===b){D=T,++D.usedTimes;break}}return D===void 0&&(D=new yx(n,b,S,r),c.push(D)),D}function I(S){if(--S.usedTimes===0){let b=c.indexOf(S);c[b]=c[c.length-1],c.pop(),S.destroy()}}function A(S){l.remove(S)}function F(){l.dispose()}return{getParameters:p,getProgramCacheKey:m,getUniforms:M,acquireProgram:U,releaseProgram:I,releaseShaderCache:A,programs:c,dispose:F}}function xx(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function bx(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function cp(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function hp(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(u,f,d,g,y,p){let m=n[e];return m===void 0?(m={id:u.id,object:u,geometry:f,material:d,groupOrder:g,renderOrder:u.renderOrder,z:y,group:p},n[e]=m):(m.id=u.id,m.object=u,m.geometry=f,m.material=d,m.groupOrder=g,m.renderOrder=u.renderOrder,m.z=y,m.group=p),e++,m}function a(u,f,d,g,y,p){let m=o(u,f,d,g,y,p);d.transmission>0?i.push(m):d.transparent===!0?s.push(m):t.push(m)}function l(u,f,d,g,y,p){let m=o(u,f,d,g,y,p);d.transmission>0?i.unshift(m):d.transparent===!0?s.unshift(m):t.unshift(m)}function c(u,f){t.length>1&&t.sort(u||bx),i.length>1&&i.sort(f||cp),s.length>1&&s.sort(f||cp)}function h(){for(let u=e,f=n.length;u<f;u++){let d=n[u];if(d.id===null)break;d.id=null,d.object=null,d.geometry=null,d.material=null,d.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:h,sort:c}}function Mx(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new hp,n.set(i,[o])):s>=r.length?(o=new hp,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function Ex(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new v,color:new ge};break;case"SpotLight":t={position:new v,direction:new v,color:new ge,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new v,color:new ge,distance:0,decay:0};break;case"HemisphereLight":t={direction:new v,skyColor:new ge,groundColor:new ge};break;case"RectAreaLight":t={color:new ge,position:new v,halfWidth:new v,halfHeight:new v};break}return n[e.id]=t,t}}}function Sx(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"SpotLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j};break;case"PointLight":t={shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new j,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var wx=0;function Tx(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Ax(n,e){let t=new Ex,i=Sx(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let h=0;h<9;h++)s.probe.push(new v);let r=new v,o=new bt,a=new bt;function l(h,u){let f=0,d=0,g=0;for(let L=0;L<9;L++)s.probe[L].set(0,0,0);let y=0,p=0,m=0,x=0,_=0,M=0,U=0,I=0,A=0,F=0,S=0;h.sort(Tx);let b=u===!0?Math.PI:1;for(let L=0,V=h.length;L<V;L++){let T=h[L],N=T.color,H=T.intensity,q=T.distance,Q=T.shadow&&T.shadow.map?T.shadow.map.texture:null;if(T.isAmbientLight)f+=N.r*H*b,d+=N.g*H*b,g+=N.b*H*b;else if(T.isLightProbe){for(let $=0;$<9;$++)s.probe[$].addScaledVector(T.sh.coefficients[$],H);S++}else if(T.isDirectionalLight){let $=t.get(T);if($.color.copy(T.color).multiplyScalar(T.intensity*b),T.castShadow){let re=T.shadow,ae=i.get(T);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.directionalShadow[y]=ae,s.directionalShadowMap[y]=Q,s.directionalShadowMatrix[y]=T.shadow.matrix,M++}s.directional[y]=$,y++}else if(T.isSpotLight){let $=t.get(T);$.position.setFromMatrixPosition(T.matrixWorld),$.color.copy(N).multiplyScalar(H*b),$.distance=q,$.coneCos=Math.cos(T.angle),$.penumbraCos=Math.cos(T.angle*(1-T.penumbra)),$.decay=T.decay,s.spot[m]=$;let re=T.shadow;if(T.map&&(s.spotLightMap[A]=T.map,A++,re.updateMatrices(T),T.castShadow&&F++),s.spotLightMatrix[m]=re.matrix,T.castShadow){let ae=i.get(T);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,s.spotShadow[m]=ae,s.spotShadowMap[m]=Q,I++}m++}else if(T.isRectAreaLight){let $=t.get(T);$.color.copy(N).multiplyScalar(H),$.halfWidth.set(T.width*.5,0,0),$.halfHeight.set(0,T.height*.5,0),s.rectArea[x]=$,x++}else if(T.isPointLight){let $=t.get(T);if($.color.copy(T.color).multiplyScalar(T.intensity*b),$.distance=T.distance,$.decay=T.decay,T.castShadow){let re=T.shadow,ae=i.get(T);ae.shadowBias=re.bias,ae.shadowNormalBias=re.normalBias,ae.shadowRadius=re.radius,ae.shadowMapSize=re.mapSize,ae.shadowCameraNear=re.camera.near,ae.shadowCameraFar=re.camera.far,s.pointShadow[p]=ae,s.pointShadowMap[p]=Q,s.pointShadowMatrix[p]=T.shadow.matrix,U++}s.point[p]=$,p++}else if(T.isHemisphereLight){let $=t.get(T);$.skyColor.copy(T.color).multiplyScalar(H*b),$.groundColor.copy(T.groundColor).multiplyScalar(H*b),s.hemi[_]=$,_++}}x>0&&(e.isWebGL2?n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Se.LTC_FLOAT_1,s.rectAreaLTC2=Se.LTC_FLOAT_2):(s.rectAreaLTC1=Se.LTC_HALF_1,s.rectAreaLTC2=Se.LTC_HALF_2):n.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Se.LTC_FLOAT_1,s.rectAreaLTC2=Se.LTC_FLOAT_2):n.has("OES_texture_half_float_linear")===!0?(s.rectAreaLTC1=Se.LTC_HALF_1,s.rectAreaLTC2=Se.LTC_HALF_2):console.error("THREE.WebGLRenderer: Unable to use RectAreaLight. Missing WebGL extensions.")),s.ambient[0]=f,s.ambient[1]=d,s.ambient[2]=g;let D=s.hash;(D.directionalLength!==y||D.pointLength!==p||D.spotLength!==m||D.rectAreaLength!==x||D.hemiLength!==_||D.numDirectionalShadows!==M||D.numPointShadows!==U||D.numSpotShadows!==I||D.numSpotMaps!==A||D.numLightProbes!==S)&&(s.directional.length=y,s.spot.length=m,s.rectArea.length=x,s.point.length=p,s.hemi.length=_,s.directionalShadow.length=M,s.directionalShadowMap.length=M,s.pointShadow.length=U,s.pointShadowMap.length=U,s.spotShadow.length=I,s.spotShadowMap.length=I,s.directionalShadowMatrix.length=M,s.pointShadowMatrix.length=U,s.spotLightMatrix.length=I+A-F,s.spotLightMap.length=A,s.numSpotLightShadowsWithMaps=F,s.numLightProbes=S,D.directionalLength=y,D.pointLength=p,D.spotLength=m,D.rectAreaLength=x,D.hemiLength=_,D.numDirectionalShadows=M,D.numPointShadows=U,D.numSpotShadows=I,D.numSpotMaps=A,D.numLightProbes=S,s.version=wx++)}function c(h,u){let f=0,d=0,g=0,y=0,p=0,m=u.matrixWorldInverse;for(let x=0,_=h.length;x<_;x++){let M=h[x];if(M.isDirectionalLight){let U=s.directional[f];U.direction.setFromMatrixPosition(M.matrixWorld),r.setFromMatrixPosition(M.target.matrixWorld),U.direction.sub(r),U.direction.transformDirection(m),f++}else if(M.isSpotLight){let U=s.spot[g];U.position.setFromMatrixPosition(M.matrixWorld),U.position.applyMatrix4(m),U.direction.setFromMatrixPosition(M.matrixWorld),r.setFromMatrixPosition(M.target.matrixWorld),U.direction.sub(r),U.direction.transformDirection(m),g++}else if(M.isRectAreaLight){let U=s.rectArea[y];U.position.setFromMatrixPosition(M.matrixWorld),U.position.applyMatrix4(m),a.identity(),o.copy(M.matrixWorld),o.premultiply(m),a.extractRotation(o),U.halfWidth.set(M.width*.5,0,0),U.halfHeight.set(0,M.height*.5,0),U.halfWidth.applyMatrix4(a),U.halfHeight.applyMatrix4(a),y++}else if(M.isPointLight){let U=s.point[d];U.position.setFromMatrixPosition(M.matrixWorld),U.position.applyMatrix4(m),d++}else if(M.isHemisphereLight){let U=s.hemi[p];U.direction.setFromMatrixPosition(M.matrixWorld),U.direction.transformDirection(m),p++}}}return{setup:l,setupView:c,state:s}}function up(n,e){let t=new Ax(n,e),i=[],s=[];function r(){i.length=0,s.length=0}function o(u){i.push(u)}function a(u){s.push(u)}function l(u){t.setup(i,u)}function c(u){t.setupView(i,u)}return{init:r,state:{lightsArray:i,shadowsArray:s,lights:t},setupLights:l,setupLightsView:c,pushLight:o,pushShadow:a}}function Rx(n,e){let t=new WeakMap;function i(r,o=0){let a=t.get(r),l;return a===void 0?(l=new up(n,e),t.set(r,[l])):o>=a.length?(l=new up(n,e),a.push(l)):l=a[o],l}function s(){t=new WeakMap}return{get:i,dispose:s}}var uu=class extends Bi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Eg,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},fu=class extends Bi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},Cx=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Px=`uniform sampler2D shadow_pass;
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
}`;function Ix(n,e,t){let i=new sa,s=new j,r=new j,o=new Ht,a=new uu({depthPacking:Sg}),l=new fu,c={},h=t.maxTextureSize,u={[zi]:sn,[sn]:zi,[vt]:vt},f=new nn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new j},radius:{value:4}},vertexShader:Cx,fragmentShader:Px}),d=f.clone();d.defines.HORIZONTAL_PASS=1;let g=new Ft;g.setAttribute("position",new wn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new it(g,f),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Tp;let m=this.type;this.render=function(I,A,F){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||I.length===0)return;let S=n.getRenderTarget(),b=n.getActiveCubeFace(),D=n.getActiveMipmapLevel(),L=n.state;L.setBlending(Ui),L.buffers.color.setClear(1,1,1,1),L.buffers.depth.setTest(!0),L.setScissorTest(!1);let V=m!==ts&&this.type===ts,T=m===ts&&this.type!==ts;for(let N=0,H=I.length;N<H;N++){let q=I[N],Q=q.shadow;if(Q===void 0){console.warn("THREE.WebGLShadowMap:",q,"has no shadow.");continue}if(Q.autoUpdate===!1&&Q.needsUpdate===!1)continue;s.copy(Q.mapSize);let $=Q.getFrameExtents();if(s.multiply($),r.copy(Q.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/$.x),s.x=r.x*$.x,Q.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/$.y),s.y=r.y*$.y,Q.mapSize.y=r.y)),Q.map===null||V===!0||T===!0){let ae=this.type!==ts?{minFilter:Un,magFilter:Un}:{};Q.map!==null&&Q.map.dispose(),Q.map=new dn(s.x,s.y,ae),Q.map.texture.name=q.name+".shadowMap",Q.camera.updateProjectionMatrix()}n.setRenderTarget(Q.map),n.clear();let re=Q.getViewportCount();for(let ae=0;ae<re;ae++){let pe=Q.getViewport(ae);o.set(r.x*pe.x,r.y*pe.y,r.x*pe.z,r.y*pe.w),L.viewport(o),Q.updateMatrices(q,ae),i=Q.getFrustum(),M(A,F,Q.camera,q,this.type)}Q.isPointLightShadow!==!0&&this.type===ts&&x(Q,F),Q.needsUpdate=!1}m=this.type,p.needsUpdate=!1,n.setRenderTarget(S,b,D)};function x(I,A){let F=e.update(y);f.defines.VSM_SAMPLES!==I.blurSamples&&(f.defines.VSM_SAMPLES=I.blurSamples,d.defines.VSM_SAMPLES=I.blurSamples,f.needsUpdate=!0,d.needsUpdate=!0),I.mapPass===null&&(I.mapPass=new dn(s.x,s.y)),f.uniforms.shadow_pass.value=I.map.texture,f.uniforms.resolution.value=I.mapSize,f.uniforms.radius.value=I.radius,n.setRenderTarget(I.mapPass),n.clear(),n.renderBufferDirect(A,null,F,f,y,null),d.uniforms.shadow_pass.value=I.mapPass.texture,d.uniforms.resolution.value=I.mapSize,d.uniforms.radius.value=I.radius,n.setRenderTarget(I.map),n.clear(),n.renderBufferDirect(A,null,F,d,y,null)}function _(I,A,F,S){let b=null,D=F.isPointLight===!0?I.customDistanceMaterial:I.customDepthMaterial;if(D!==void 0)b=D;else if(b=F.isPointLight===!0?l:a,n.localClippingEnabled&&A.clipShadows===!0&&Array.isArray(A.clippingPlanes)&&A.clippingPlanes.length!==0||A.displacementMap&&A.displacementScale!==0||A.alphaMap&&A.alphaTest>0||A.map&&A.alphaTest>0){let L=b.uuid,V=A.uuid,T=c[L];T===void 0&&(T={},c[L]=T);let N=T[V];N===void 0&&(N=b.clone(),T[V]=N,A.addEventListener("dispose",U)),b=N}if(b.visible=A.visible,b.wireframe=A.wireframe,S===ts?b.side=A.shadowSide!==null?A.shadowSide:A.side:b.side=A.shadowSide!==null?A.shadowSide:u[A.side],b.alphaMap=A.alphaMap,b.alphaTest=A.alphaTest,b.map=A.map,b.clipShadows=A.clipShadows,b.clippingPlanes=A.clippingPlanes,b.clipIntersection=A.clipIntersection,b.displacementMap=A.displacementMap,b.displacementScale=A.displacementScale,b.displacementBias=A.displacementBias,b.wireframeLinewidth=A.wireframeLinewidth,b.linewidth=A.linewidth,F.isPointLight===!0&&b.isMeshDistanceMaterial===!0){let L=n.properties.get(b);L.light=F}return b}function M(I,A,F,S,b){if(I.visible===!1)return;if(I.layers.test(A.layers)&&(I.isMesh||I.isLine||I.isPoints)&&(I.castShadow||I.receiveShadow&&b===ts)&&(!I.frustumCulled||i.intersectsObject(I))){I.modelViewMatrix.multiplyMatrices(F.matrixWorldInverse,I.matrixWorld);let V=e.update(I),T=I.material;if(Array.isArray(T)){let N=V.groups;for(let H=0,q=N.length;H<q;H++){let Q=N[H],$=T[Q.materialIndex];if($&&$.visible){let re=_(I,$,S,b);I.onBeforeShadow(n,I,A,F,V,re,Q),n.renderBufferDirect(F,null,V,re,I,Q),I.onAfterShadow(n,I,A,F,V,re,Q)}}}else if(T.visible){let N=_(I,T,S,b);I.onBeforeShadow(n,I,A,F,V,N,null),n.renderBufferDirect(F,null,V,N,I,null),I.onAfterShadow(n,I,A,F,V,N,null)}}let L=I.children;for(let V=0,T=L.length;V<T;V++)M(L[V],A,F,S,b)}function U(I){I.target.removeEventListener("dispose",U);for(let F in c){let S=c[F],b=I.target.uuid;b in S&&(S[b].dispose(),delete S[b])}}}function Lx(n,e,t){let i=t.isWebGL2;function s(){let B=!1,ve=new Ht,xe=null,Ge=new Ht(0,0,0,0);return{setMask:function(ze){xe!==ze&&!B&&(n.colorMask(ze,ze,ze,ze),xe=ze)},setLocked:function(ze){B=ze},setClear:function(ze,xt,St,hn,Pn){Pn===!0&&(ze*=hn,xt*=hn,St*=hn),ve.set(ze,xt,St,hn),Ge.equals(ve)===!1&&(n.clearColor(ze,xt,St,hn),Ge.copy(ve))},reset:function(){B=!1,xe=null,Ge.set(-1,0,0,0)}}}function r(){let B=!1,ve=null,xe=null,Ge=null;return{setTest:function(ze){ze?Ye(n.DEPTH_TEST):Le(n.DEPTH_TEST)},setMask:function(ze){ve!==ze&&!B&&(n.depthMask(ze),ve=ze)},setFunc:function(ze){if(xe!==ze){switch(ze){case sg:n.depthFunc(n.NEVER);break;case rg:n.depthFunc(n.ALWAYS);break;case og:n.depthFunc(n.LESS);break;case wl:n.depthFunc(n.LEQUAL);break;case ag:n.depthFunc(n.EQUAL);break;case lg:n.depthFunc(n.GEQUAL);break;case cg:n.depthFunc(n.GREATER);break;case hg:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}xe=ze}},setLocked:function(ze){B=ze},setClear:function(ze){Ge!==ze&&(n.clearDepth(ze),Ge=ze)},reset:function(){B=!1,ve=null,xe=null,Ge=null}}}function o(){let B=!1,ve=null,xe=null,Ge=null,ze=null,xt=null,St=null,hn=null,Pn=null;return{setTest:function(Nt){B||(Nt?Ye(n.STENCIL_TEST):Le(n.STENCIL_TEST))},setMask:function(Nt){ve!==Nt&&!B&&(n.stencilMask(Nt),ve=Nt)},setFunc:function(Nt,In,Ii){(xe!==Nt||Ge!==In||ze!==Ii)&&(n.stencilFunc(Nt,In,Ii),xe=Nt,Ge=In,ze=Ii)},setOp:function(Nt,In,Ii){(xt!==Nt||St!==In||hn!==Ii)&&(n.stencilOp(Nt,In,Ii),xt=Nt,St=In,hn=Ii)},setLocked:function(Nt){B=Nt},setClear:function(Nt){Pn!==Nt&&(n.clearStencil(Nt),Pn=Nt)},reset:function(){B=!1,ve=null,xe=null,Ge=null,ze=null,xt=null,St=null,hn=null,Pn=null}}}let a=new s,l=new r,c=new o,h=new WeakMap,u=new WeakMap,f={},d={},g=new WeakMap,y=[],p=null,m=!1,x=null,_=null,M=null,U=null,I=null,A=null,F=null,S=new ge(0,0,0),b=0,D=!1,L=null,V=null,T=null,N=null,H=null,q=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),Q=!1,$=0,re=n.getParameter(n.VERSION);re.indexOf("WebGL")!==-1?($=parseFloat(/^WebGL (\d)/.exec(re)[1]),Q=$>=1):re.indexOf("OpenGL ES")!==-1&&($=parseFloat(/^OpenGL ES (\d)/.exec(re)[1]),Q=$>=2);let ae=null,pe={},Z=n.getParameter(n.SCISSOR_BOX),ie=n.getParameter(n.VIEWPORT),Ee=new Ht().fromArray(Z),Re=new Ht().fromArray(ie);function Ae(B,ve,xe,Ge){let ze=new Uint8Array(4),xt=n.createTexture();n.bindTexture(B,xt),n.texParameteri(B,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(B,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let St=0;St<xe;St++)i&&(B===n.TEXTURE_3D||B===n.TEXTURE_2D_ARRAY)?n.texImage3D(ve,0,n.RGBA,1,1,Ge,0,n.RGBA,n.UNSIGNED_BYTE,ze):n.texImage2D(ve+St,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,ze);return xt}let Xe={};Xe[n.TEXTURE_2D]=Ae(n.TEXTURE_2D,n.TEXTURE_2D,1),Xe[n.TEXTURE_CUBE_MAP]=Ae(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),i&&(Xe[n.TEXTURE_2D_ARRAY]=Ae(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Xe[n.TEXTURE_3D]=Ae(n.TEXTURE_3D,n.TEXTURE_3D,1,1)),a.setClear(0,0,0,1),l.setClear(1),c.setClear(0),Ye(n.DEPTH_TEST),l.setFunc(wl),Te(!1),C(qf),Ye(n.CULL_FACE),ne(Ui);function Ye(B){f[B]!==!0&&(n.enable(B),f[B]=!0)}function Le(B){f[B]!==!1&&(n.disable(B),f[B]=!1)}function Ze(B,ve){return d[B]!==ve?(n.bindFramebuffer(B,ve),d[B]=ve,i&&(B===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=ve),B===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=ve)),!0):!1}function k(B,ve){let xe=y,Ge=!1;if(B)if(xe=g.get(ve),xe===void 0&&(xe=[],g.set(ve,xe)),B.isWebGLMultipleRenderTargets){let ze=B.texture;if(xe.length!==ze.length||xe[0]!==n.COLOR_ATTACHMENT0){for(let xt=0,St=ze.length;xt<St;xt++)xe[xt]=n.COLOR_ATTACHMENT0+xt;xe.length=ze.length,Ge=!0}}else xe[0]!==n.COLOR_ATTACHMENT0&&(xe[0]=n.COLOR_ATTACHMENT0,Ge=!0);else xe[0]!==n.BACK&&(xe[0]=n.BACK,Ge=!0);Ge&&(t.isWebGL2?n.drawBuffers(xe):e.get("WEBGL_draw_buffers").drawBuffersWEBGL(xe))}function _e(B){return p!==B?(n.useProgram(B),p=B,!0):!1}let te={[er]:n.FUNC_ADD,[Gm]:n.FUNC_SUBTRACT,[Wm]:n.FUNC_REVERSE_SUBTRACT};if(i)te[Jf]=n.MIN,te[Kf]=n.MAX;else{let B=e.get("EXT_blend_minmax");B!==null&&(te[Jf]=B.MIN_EXT,te[Kf]=B.MAX_EXT)}let de={[Xm]:n.ZERO,[qm]:n.ONE,[Ym]:n.SRC_COLOR,[Yh]:n.SRC_ALPHA,[Qm]:n.SRC_ALPHA_SATURATE,[$m]:n.DST_COLOR,[Jm]:n.DST_ALPHA,[Zm]:n.ONE_MINUS_SRC_COLOR,[Zh]:n.ONE_MINUS_SRC_ALPHA,[jm]:n.ONE_MINUS_DST_COLOR,[Km]:n.ONE_MINUS_DST_ALPHA,[eg]:n.CONSTANT_COLOR,[tg]:n.ONE_MINUS_CONSTANT_COLOR,[ng]:n.CONSTANT_ALPHA,[ig]:n.ONE_MINUS_CONSTANT_ALPHA};function ne(B,ve,xe,Ge,ze,xt,St,hn,Pn,Nt){if(B===Ui){m===!0&&(Le(n.BLEND),m=!1);return}if(m===!1&&(Ye(n.BLEND),m=!0),B!==Vm){if(B!==x||Nt!==D){if((_!==er||I!==er)&&(n.blendEquation(n.FUNC_ADD),_=er,I=er),Nt)switch(B){case Ss:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Oi:n.blendFunc(n.ONE,n.ONE);break;case Yf:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Zf:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}else switch(B){case Ss:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Oi:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Yf:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Zf:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}M=null,U=null,A=null,F=null,S.set(0,0,0),b=0,x=B,D=Nt}return}ze=ze||ve,xt=xt||xe,St=St||Ge,(ve!==_||ze!==I)&&(n.blendEquationSeparate(te[ve],te[ze]),_=ve,I=ze),(xe!==M||Ge!==U||xt!==A||St!==F)&&(n.blendFuncSeparate(de[xe],de[Ge],de[xt],de[St]),M=xe,U=Ge,A=xt,F=St),(hn.equals(S)===!1||Pn!==b)&&(n.blendColor(hn.r,hn.g,hn.b,Pn),S.copy(hn),b=Pn),x=B,D=!1}function Ue(B,ve){B.side===vt?Le(n.CULL_FACE):Ye(n.CULL_FACE);let xe=B.side===sn;ve&&(xe=!xe),Te(xe),B.blending===Ss&&B.transparent===!1?ne(Ui):ne(B.blending,B.blendEquation,B.blendSrc,B.blendDst,B.blendEquationAlpha,B.blendSrcAlpha,B.blendDstAlpha,B.blendColor,B.blendAlpha,B.premultipliedAlpha),l.setFunc(B.depthFunc),l.setTest(B.depthTest),l.setMask(B.depthWrite),a.setMask(B.colorWrite);let Ge=B.stencilWrite;c.setTest(Ge),Ge&&(c.setMask(B.stencilWriteMask),c.setFunc(B.stencilFunc,B.stencilRef,B.stencilFuncMask),c.setOp(B.stencilFail,B.stencilZFail,B.stencilZPass)),X(B.polygonOffset,B.polygonOffsetFactor,B.polygonOffsetUnits),B.alphaToCoverage===!0?Ye(n.SAMPLE_ALPHA_TO_COVERAGE):Le(n.SAMPLE_ALPHA_TO_COVERAGE)}function Te(B){L!==B&&(B?n.frontFace(n.CW):n.frontFace(n.CCW),L=B)}function C(B){B!==Bm?(Ye(n.CULL_FACE),B!==V&&(B===qf?n.cullFace(n.BACK):B===Hm?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Le(n.CULL_FACE),V=B}function w(B){B!==T&&(Q&&n.lineWidth(B),T=B)}function X(B,ve,xe){B?(Ye(n.POLYGON_OFFSET_FILL),(N!==ve||H!==xe)&&(n.polygonOffset(ve,xe),N=ve,H=xe)):Le(n.POLYGON_OFFSET_FILL)}function ue(B){B?Ye(n.SCISSOR_TEST):Le(n.SCISSOR_TEST)}function le(B){B===void 0&&(B=n.TEXTURE0+q-1),ae!==B&&(n.activeTexture(B),ae=B)}function oe(B,ve,xe){xe===void 0&&(ae===null?xe=n.TEXTURE0+q-1:xe=ae);let Ge=pe[xe];Ge===void 0&&(Ge={type:void 0,texture:void 0},pe[xe]=Ge),(Ge.type!==B||Ge.texture!==ve)&&(ae!==xe&&(n.activeTexture(xe),ae=xe),n.bindTexture(B,ve||Xe[B]),Ge.type=B,Ge.texture=ve)}function Ie(){let B=pe[ae];B!==void 0&&B.type!==void 0&&(n.bindTexture(B.type,null),B.type=void 0,B.texture=void 0)}function we(){try{n.compressedTexImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ce(){try{n.compressedTexImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Fe(){try{n.texSubImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function je(){try{n.texSubImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function ce(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function lt(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function z(){try{n.texStorage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function he(){try{n.texStorage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Me(){try{n.texImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function me(){try{n.texImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ne(B){Ee.equals(B)===!1&&(n.scissor(B.x,B.y,B.z,B.w),Ee.copy(B))}function ct(B){Re.equals(B)===!1&&(n.viewport(B.x,B.y,B.z,B.w),Re.copy(B))}function gt(B,ve){let xe=u.get(ve);xe===void 0&&(xe=new WeakMap,u.set(ve,xe));let Ge=xe.get(B);Ge===void 0&&(Ge=n.getUniformBlockIndex(ve,B.name),xe.set(B,Ge))}function ot(B,ve){let Ge=u.get(ve).get(B);h.get(ve)!==Ge&&(n.uniformBlockBinding(ve,Ge,B.__bindingPointIndex),h.set(ve,Ge))}function be(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),i===!0&&(n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null)),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),f={},ae=null,pe={},d={},g=new WeakMap,y=[],p=null,m=!1,x=null,_=null,M=null,U=null,I=null,A=null,F=null,S=new ge(0,0,0),b=0,D=!1,L=null,V=null,T=null,N=null,H=null,Ee.set(0,0,n.canvas.width,n.canvas.height),Re.set(0,0,n.canvas.width,n.canvas.height),a.reset(),l.reset(),c.reset()}return{buffers:{color:a,depth:l,stencil:c},enable:Ye,disable:Le,bindFramebuffer:Ze,drawBuffers:k,useProgram:_e,setBlending:ne,setMaterial:Ue,setFlipSided:Te,setCullFace:C,setLineWidth:w,setPolygonOffset:X,setScissorTest:ue,activeTexture:le,bindTexture:oe,unbindTexture:Ie,compressedTexImage2D:we,compressedTexImage3D:Ce,texImage2D:Me,texImage3D:me,updateUBOMapping:gt,uniformBlockBinding:ot,texStorage2D:z,texStorage3D:he,texSubImage2D:Fe,texSubImage3D:je,compressedTexSubImage2D:ce,compressedTexSubImage3D:lt,scissor:Ne,viewport:ct,reset:be}}function Dx(n,e,t,i,s,r,o){let a=s.isWebGL2,l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),h=new WeakMap,u,f=new WeakMap,d=!1;try{d=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(C,w){return d?new OffscreenCanvas(C,w):Dl("canvas")}function y(C,w,X,ue){let le=1;if((C.width>ue||C.height>ue)&&(le=ue/Math.max(C.width,C.height)),le<1||w===!0)if(typeof HTMLImageElement<"u"&&C instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&C instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&C instanceof ImageBitmap){let oe=w?Ll:Math.floor,Ie=oe(le*C.width),we=oe(le*C.height);u===void 0&&(u=g(Ie,we));let Ce=X?g(Ie,we):u;return Ce.width=Ie,Ce.height=we,Ce.getContext("2d").drawImage(C,0,0,Ie,we),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+C.width+"x"+C.height+") to ("+Ie+"x"+we+")."),Ce}else return"data"in C&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+C.width+"x"+C.height+")."),C;return C}function p(C){return eu(C.width)&&eu(C.height)}function m(C){return a?!1:C.wrapS!==Mi||C.wrapT!==Mi||C.minFilter!==Un&&C.minFilter!==li}function x(C,w){return C.generateMipmaps&&w&&C.minFilter!==Un&&C.minFilter!==li}function _(C){n.generateMipmap(C)}function M(C,w,X,ue,le=!1){if(a===!1)return w;if(C!==null){if(n[C]!==void 0)return n[C];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+C+"'")}let oe=w;if(w===n.RED&&(X===n.FLOAT&&(oe=n.R32F),X===n.HALF_FLOAT&&(oe=n.R16F),X===n.UNSIGNED_BYTE&&(oe=n.R8)),w===n.RED_INTEGER&&(X===n.UNSIGNED_BYTE&&(oe=n.R8UI),X===n.UNSIGNED_SHORT&&(oe=n.R16UI),X===n.UNSIGNED_INT&&(oe=n.R32UI),X===n.BYTE&&(oe=n.R8I),X===n.SHORT&&(oe=n.R16I),X===n.INT&&(oe=n.R32I)),w===n.RG&&(X===n.FLOAT&&(oe=n.RG32F),X===n.HALF_FLOAT&&(oe=n.RG16F),X===n.UNSIGNED_BYTE&&(oe=n.RG8)),w===n.RGBA){let Ie=le?Rl:wt.getTransfer(ue);X===n.FLOAT&&(oe=n.RGBA32F),X===n.HALF_FLOAT&&(oe=n.RGBA16F),X===n.UNSIGNED_BYTE&&(oe=Ie===Dt?n.SRGB8_ALPHA8:n.RGBA8),X===n.UNSIGNED_SHORT_4_4_4_4&&(oe=n.RGBA4),X===n.UNSIGNED_SHORT_5_5_5_1&&(oe=n.RGB5_A1)}return(oe===n.R16F||oe===n.R32F||oe===n.RG16F||oe===n.RG32F||oe===n.RGBA16F||oe===n.RGBA32F)&&e.get("EXT_color_buffer_float"),oe}function U(C,w,X){return x(C,X)===!0||C.isFramebufferTexture&&C.minFilter!==Un&&C.minFilter!==li?Math.log2(Math.max(w.width,w.height))+1:C.mipmaps!==void 0&&C.mipmaps.length>0?C.mipmaps.length:C.isCompressedTexture&&Array.isArray(C.image)?w.mipmaps.length:1}function I(C){return C===Un||C===$f||C===uh?n.NEAREST:n.LINEAR}function A(C){let w=C.target;w.removeEventListener("dispose",A),S(w),w.isVideoTexture&&h.delete(w)}function F(C){let w=C.target;w.removeEventListener("dispose",F),D(w)}function S(C){let w=i.get(C);if(w.__webglInit===void 0)return;let X=C.source,ue=f.get(X);if(ue){let le=ue[w.__cacheKey];le.usedTimes--,le.usedTimes===0&&b(C),Object.keys(ue).length===0&&f.delete(X)}i.remove(C)}function b(C){let w=i.get(C);n.deleteTexture(w.__webglTexture);let X=C.source,ue=f.get(X);delete ue[w.__cacheKey],o.memory.textures--}function D(C){let w=C.texture,X=i.get(C),ue=i.get(w);if(ue.__webglTexture!==void 0&&(n.deleteTexture(ue.__webglTexture),o.memory.textures--),C.depthTexture&&C.depthTexture.dispose(),C.isWebGLCubeRenderTarget)for(let le=0;le<6;le++){if(Array.isArray(X.__webglFramebuffer[le]))for(let oe=0;oe<X.__webglFramebuffer[le].length;oe++)n.deleteFramebuffer(X.__webglFramebuffer[le][oe]);else n.deleteFramebuffer(X.__webglFramebuffer[le]);X.__webglDepthbuffer&&n.deleteRenderbuffer(X.__webglDepthbuffer[le])}else{if(Array.isArray(X.__webglFramebuffer))for(let le=0;le<X.__webglFramebuffer.length;le++)n.deleteFramebuffer(X.__webglFramebuffer[le]);else n.deleteFramebuffer(X.__webglFramebuffer);if(X.__webglDepthbuffer&&n.deleteRenderbuffer(X.__webglDepthbuffer),X.__webglMultisampledFramebuffer&&n.deleteFramebuffer(X.__webglMultisampledFramebuffer),X.__webglColorRenderbuffer)for(let le=0;le<X.__webglColorRenderbuffer.length;le++)X.__webglColorRenderbuffer[le]&&n.deleteRenderbuffer(X.__webglColorRenderbuffer[le]);X.__webglDepthRenderbuffer&&n.deleteRenderbuffer(X.__webglDepthRenderbuffer)}if(C.isWebGLMultipleRenderTargets)for(let le=0,oe=w.length;le<oe;le++){let Ie=i.get(w[le]);Ie.__webglTexture&&(n.deleteTexture(Ie.__webglTexture),o.memory.textures--),i.remove(w[le])}i.remove(w),i.remove(C)}let L=0;function V(){L=0}function T(){let C=L;return C>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+C+" texture units while this GPU supports only "+s.maxTextures),L+=1,C}function N(C){let w=[];return w.push(C.wrapS),w.push(C.wrapT),w.push(C.wrapR||0),w.push(C.magFilter),w.push(C.minFilter),w.push(C.anisotropy),w.push(C.internalFormat),w.push(C.format),w.push(C.type),w.push(C.generateMipmaps),w.push(C.premultiplyAlpha),w.push(C.flipY),w.push(C.unpackAlignment),w.push(C.colorSpace),w.join()}function H(C,w){let X=i.get(C);if(C.isVideoTexture&&Ue(C),C.isRenderTargetTexture===!1&&C.version>0&&X.__version!==C.version){let ue=C.image;if(ue===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ue.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{Ee(X,C,w);return}}t.bindTexture(n.TEXTURE_2D,X.__webglTexture,n.TEXTURE0+w)}function q(C,w){let X=i.get(C);if(C.version>0&&X.__version!==C.version){Ee(X,C,w);return}t.bindTexture(n.TEXTURE_2D_ARRAY,X.__webglTexture,n.TEXTURE0+w)}function Q(C,w){let X=i.get(C);if(C.version>0&&X.__version!==C.version){Ee(X,C,w);return}t.bindTexture(n.TEXTURE_3D,X.__webglTexture,n.TEXTURE0+w)}function $(C,w){let X=i.get(C);if(C.version>0&&X.__version!==C.version){Re(X,C,w);return}t.bindTexture(n.TEXTURE_CUBE_MAP,X.__webglTexture,n.TEXTURE0+w)}let re={[ea]:n.REPEAT,[Mi]:n.CLAMP_TO_EDGE,[$h]:n.MIRRORED_REPEAT},ae={[Un]:n.NEAREST,[$f]:n.NEAREST_MIPMAP_NEAREST,[uh]:n.NEAREST_MIPMAP_LINEAR,[li]:n.LINEAR,[pg]:n.LINEAR_MIPMAP_NEAREST,[ta]:n.LINEAR_MIPMAP_LINEAR},pe={[Tg]:n.NEVER,[Lg]:n.ALWAYS,[Ag]:n.LESS,[Fp]:n.LEQUAL,[Rg]:n.EQUAL,[Ig]:n.GEQUAL,[Cg]:n.GREATER,[Pg]:n.NOTEQUAL};function Z(C,w,X){if(X?(n.texParameteri(C,n.TEXTURE_WRAP_S,re[w.wrapS]),n.texParameteri(C,n.TEXTURE_WRAP_T,re[w.wrapT]),(C===n.TEXTURE_3D||C===n.TEXTURE_2D_ARRAY)&&n.texParameteri(C,n.TEXTURE_WRAP_R,re[w.wrapR]),n.texParameteri(C,n.TEXTURE_MAG_FILTER,ae[w.magFilter]),n.texParameteri(C,n.TEXTURE_MIN_FILTER,ae[w.minFilter])):(n.texParameteri(C,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(C,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),(C===n.TEXTURE_3D||C===n.TEXTURE_2D_ARRAY)&&n.texParameteri(C,n.TEXTURE_WRAP_R,n.CLAMP_TO_EDGE),(w.wrapS!==Mi||w.wrapT!==Mi)&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.wrapS and Texture.wrapT should be set to THREE.ClampToEdgeWrapping."),n.texParameteri(C,n.TEXTURE_MAG_FILTER,I(w.magFilter)),n.texParameteri(C,n.TEXTURE_MIN_FILTER,I(w.minFilter)),w.minFilter!==Un&&w.minFilter!==li&&console.warn("THREE.WebGLRenderer: Texture is not power of two. Texture.minFilter should be set to THREE.NearestFilter or THREE.LinearFilter.")),w.compareFunction&&(n.texParameteri(C,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(C,n.TEXTURE_COMPARE_FUNC,pe[w.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){let ue=e.get("EXT_texture_filter_anisotropic");if(w.magFilter===Un||w.minFilter!==uh&&w.minFilter!==ta||w.type===Ms&&e.has("OES_texture_float_linear")===!1||a===!1&&w.type===Zn&&e.has("OES_texture_half_float_linear")===!1)return;(w.anisotropy>1||i.get(w).__currentAnisotropy)&&(n.texParameterf(C,ue.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(w.anisotropy,s.getMaxAnisotropy())),i.get(w).__currentAnisotropy=w.anisotropy)}}function ie(C,w){let X=!1;C.__webglInit===void 0&&(C.__webglInit=!0,w.addEventListener("dispose",A));let ue=w.source,le=f.get(ue);le===void 0&&(le={},f.set(ue,le));let oe=N(w);if(oe!==C.__cacheKey){le[oe]===void 0&&(le[oe]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,X=!0),le[oe].usedTimes++;let Ie=le[C.__cacheKey];Ie!==void 0&&(le[C.__cacheKey].usedTimes--,Ie.usedTimes===0&&b(w)),C.__cacheKey=oe,C.__webglTexture=le[oe].texture}return X}function Ee(C,w,X){let ue=n.TEXTURE_2D;(w.isDataArrayTexture||w.isCompressedArrayTexture)&&(ue=n.TEXTURE_2D_ARRAY),w.isData3DTexture&&(ue=n.TEXTURE_3D);let le=ie(C,w),oe=w.source;t.bindTexture(ue,C.__webglTexture,n.TEXTURE0+X);let Ie=i.get(oe);if(oe.version!==Ie.__version||le===!0){t.activeTexture(n.TEXTURE0+X);let we=wt.getPrimaries(wt.workingColorSpace),Ce=w.colorSpace===Fn?null:wt.getPrimaries(w.colorSpace),Fe=w.colorSpace===Fn||we===Ce?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,w.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,w.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let je=m(w)&&p(w.image)===!1,ce=y(w.image,je,!1,s.maxTextureSize);ce=Te(w,ce);let lt=p(ce)||a,z=r.convert(w.format,w.colorSpace),he=r.convert(w.type),Me=M(w.internalFormat,z,he,w.colorSpace,w.isVideoTexture);Z(ue,w,lt);let me,Ne=w.mipmaps,ct=a&&w.isVideoTexture!==!0&&Me!==Np,gt=Ie.__version===void 0||le===!0,ot=U(w,ce,lt);if(w.isDepthTexture)Me=n.DEPTH_COMPONENT,a?w.type===Ms?Me=n.DEPTH_COMPONENT32F:w.type===bs?Me=n.DEPTH_COMPONENT24:w.type===ir?Me=n.DEPTH24_STENCIL8:Me=n.DEPTH_COMPONENT16:w.type===Ms&&console.error("WebGLRenderer: Floating point depth texture requires WebGL2."),w.format===sr&&Me===n.DEPTH_COMPONENT&&w.type!==Gu&&w.type!==bs&&(console.warn("THREE.WebGLRenderer: Use UnsignedShortType or UnsignedIntType for DepthFormat DepthTexture."),w.type=bs,he=r.convert(w.type)),w.format===to&&Me===n.DEPTH_COMPONENT&&(Me=n.DEPTH_STENCIL,w.type!==ir&&(console.warn("THREE.WebGLRenderer: Use UnsignedInt248Type for DepthStencilFormat DepthTexture."),w.type=ir,he=r.convert(w.type))),gt&&(ct?t.texStorage2D(n.TEXTURE_2D,1,Me,ce.width,ce.height):t.texImage2D(n.TEXTURE_2D,0,Me,ce.width,ce.height,0,z,he,null));else if(w.isDataTexture)if(Ne.length>0&&lt){ct&&gt&&t.texStorage2D(n.TEXTURE_2D,ot,Me,Ne[0].width,Ne[0].height);for(let be=0,B=Ne.length;be<B;be++)me=Ne[be],ct?t.texSubImage2D(n.TEXTURE_2D,be,0,0,me.width,me.height,z,he,me.data):t.texImage2D(n.TEXTURE_2D,be,Me,me.width,me.height,0,z,he,me.data);w.generateMipmaps=!1}else ct?(gt&&t.texStorage2D(n.TEXTURE_2D,ot,Me,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,ce.width,ce.height,z,he,ce.data)):t.texImage2D(n.TEXTURE_2D,0,Me,ce.width,ce.height,0,z,he,ce.data);else if(w.isCompressedTexture)if(w.isCompressedArrayTexture){ct&&gt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,ot,Me,Ne[0].width,Ne[0].height,ce.depth);for(let be=0,B=Ne.length;be<B;be++)me=Ne[be],w.format!==Ei?z!==null?ct?t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,be,0,0,0,me.width,me.height,ce.depth,z,me.data,0,0):t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,be,Me,me.width,me.height,ce.depth,0,me.data,0,0):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ct?t.texSubImage3D(n.TEXTURE_2D_ARRAY,be,0,0,0,me.width,me.height,ce.depth,z,he,me.data):t.texImage3D(n.TEXTURE_2D_ARRAY,be,Me,me.width,me.height,ce.depth,0,z,he,me.data)}else{ct&&gt&&t.texStorage2D(n.TEXTURE_2D,ot,Me,Ne[0].width,Ne[0].height);for(let be=0,B=Ne.length;be<B;be++)me=Ne[be],w.format!==Ei?z!==null?ct?t.compressedTexSubImage2D(n.TEXTURE_2D,be,0,0,me.width,me.height,z,me.data):t.compressedTexImage2D(n.TEXTURE_2D,be,Me,me.width,me.height,0,me.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ct?t.texSubImage2D(n.TEXTURE_2D,be,0,0,me.width,me.height,z,he,me.data):t.texImage2D(n.TEXTURE_2D,be,Me,me.width,me.height,0,z,he,me.data)}else if(w.isDataArrayTexture)ct?(gt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,ot,Me,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ce.width,ce.height,ce.depth,z,he,ce.data)):t.texImage3D(n.TEXTURE_2D_ARRAY,0,Me,ce.width,ce.height,ce.depth,0,z,he,ce.data);else if(w.isData3DTexture)ct?(gt&&t.texStorage3D(n.TEXTURE_3D,ot,Me,ce.width,ce.height,ce.depth),t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ce.width,ce.height,ce.depth,z,he,ce.data)):t.texImage3D(n.TEXTURE_3D,0,Me,ce.width,ce.height,ce.depth,0,z,he,ce.data);else if(w.isFramebufferTexture){if(gt)if(ct)t.texStorage2D(n.TEXTURE_2D,ot,Me,ce.width,ce.height);else{let be=ce.width,B=ce.height;for(let ve=0;ve<ot;ve++)t.texImage2D(n.TEXTURE_2D,ve,Me,be,B,0,z,he,null),be>>=1,B>>=1}}else if(Ne.length>0&&lt){ct&&gt&&t.texStorage2D(n.TEXTURE_2D,ot,Me,Ne[0].width,Ne[0].height);for(let be=0,B=Ne.length;be<B;be++)me=Ne[be],ct?t.texSubImage2D(n.TEXTURE_2D,be,0,0,z,he,me):t.texImage2D(n.TEXTURE_2D,be,Me,z,he,me);w.generateMipmaps=!1}else ct?(gt&&t.texStorage2D(n.TEXTURE_2D,ot,Me,ce.width,ce.height),t.texSubImage2D(n.TEXTURE_2D,0,0,0,z,he,ce)):t.texImage2D(n.TEXTURE_2D,0,Me,z,he,ce);x(w,lt)&&_(ue),Ie.__version=oe.version,w.onUpdate&&w.onUpdate(w)}C.__version=w.version}function Re(C,w,X){if(w.image.length!==6)return;let ue=ie(C,w),le=w.source;t.bindTexture(n.TEXTURE_CUBE_MAP,C.__webglTexture,n.TEXTURE0+X);let oe=i.get(le);if(le.version!==oe.__version||ue===!0){t.activeTexture(n.TEXTURE0+X);let Ie=wt.getPrimaries(wt.workingColorSpace),we=w.colorSpace===Fn?null:wt.getPrimaries(w.colorSpace),Ce=w.colorSpace===Fn||Ie===we?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,w.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,w.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,w.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ce);let Fe=w.isCompressedTexture||w.image[0].isCompressedTexture,je=w.image[0]&&w.image[0].isDataTexture,ce=[];for(let be=0;be<6;be++)!Fe&&!je?ce[be]=y(w.image[be],!1,!0,s.maxCubemapSize):ce[be]=je?w.image[be].image:w.image[be],ce[be]=Te(w,ce[be]);let lt=ce[0],z=p(lt)||a,he=r.convert(w.format,w.colorSpace),Me=r.convert(w.type),me=M(w.internalFormat,he,Me,w.colorSpace),Ne=a&&w.isVideoTexture!==!0,ct=oe.__version===void 0||ue===!0,gt=U(w,lt,z);Z(n.TEXTURE_CUBE_MAP,w,z);let ot;if(Fe){Ne&&ct&&t.texStorage2D(n.TEXTURE_CUBE_MAP,gt,me,lt.width,lt.height);for(let be=0;be<6;be++){ot=ce[be].mipmaps;for(let B=0;B<ot.length;B++){let ve=ot[B];w.format!==Ei?he!==null?Ne?t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B,0,0,ve.width,ve.height,he,ve.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B,me,ve.width,ve.height,0,ve.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B,0,0,ve.width,ve.height,he,Me,ve.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B,me,ve.width,ve.height,0,he,Me,ve.data)}}}else{ot=w.mipmaps,Ne&&ct&&(ot.length>0&&gt++,t.texStorage2D(n.TEXTURE_CUBE_MAP,gt,me,ce[0].width,ce[0].height));for(let be=0;be<6;be++)if(je){Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,0,0,ce[be].width,ce[be].height,he,Me,ce[be].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,me,ce[be].width,ce[be].height,0,he,Me,ce[be].data);for(let B=0;B<ot.length;B++){let xe=ot[B].image[be].image;Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B+1,0,0,xe.width,xe.height,he,Me,xe.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B+1,me,xe.width,xe.height,0,he,Me,xe.data)}}else{Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,0,0,he,Me,ce[be]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,0,me,he,Me,ce[be]);for(let B=0;B<ot.length;B++){let ve=ot[B];Ne?t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B+1,0,0,he,Me,ve.image[be]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+be,B+1,me,he,Me,ve.image[be])}}}x(w,z)&&_(n.TEXTURE_CUBE_MAP),oe.__version=le.version,w.onUpdate&&w.onUpdate(w)}C.__version=w.version}function Ae(C,w,X,ue,le,oe){let Ie=r.convert(X.format,X.colorSpace),we=r.convert(X.type),Ce=M(X.internalFormat,Ie,we,X.colorSpace);if(!i.get(w).__hasExternalTextures){let je=Math.max(1,w.width>>oe),ce=Math.max(1,w.height>>oe);le===n.TEXTURE_3D||le===n.TEXTURE_2D_ARRAY?t.texImage3D(le,oe,Ce,je,ce,w.depth,0,Ie,we,null):t.texImage2D(le,oe,Ce,je,ce,0,Ie,we,null)}t.bindFramebuffer(n.FRAMEBUFFER,C),ne(w)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ue,le,i.get(X).__webglTexture,0,de(w)):(le===n.TEXTURE_2D||le>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&le<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ue,le,i.get(X).__webglTexture,oe),t.bindFramebuffer(n.FRAMEBUFFER,null)}function Xe(C,w,X){if(n.bindRenderbuffer(n.RENDERBUFFER,C),w.depthBuffer&&!w.stencilBuffer){let ue=a===!0?n.DEPTH_COMPONENT24:n.DEPTH_COMPONENT16;if(X||ne(w)){let le=w.depthTexture;le&&le.isDepthTexture&&(le.type===Ms?ue=n.DEPTH_COMPONENT32F:le.type===bs&&(ue=n.DEPTH_COMPONENT24));let oe=de(w);ne(w)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,oe,ue,w.width,w.height):n.renderbufferStorageMultisample(n.RENDERBUFFER,oe,ue,w.width,w.height)}else n.renderbufferStorage(n.RENDERBUFFER,ue,w.width,w.height);n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.RENDERBUFFER,C)}else if(w.depthBuffer&&w.stencilBuffer){let ue=de(w);X&&ne(w)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,w.width,w.height):ne(w)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ue,n.DEPTH24_STENCIL8,w.width,w.height):n.renderbufferStorage(n.RENDERBUFFER,n.DEPTH_STENCIL,w.width,w.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.RENDERBUFFER,C)}else{let ue=w.isWebGLMultipleRenderTargets===!0?w.texture:[w.texture];for(let le=0;le<ue.length;le++){let oe=ue[le],Ie=r.convert(oe.format,oe.colorSpace),we=r.convert(oe.type),Ce=M(oe.internalFormat,Ie,we,oe.colorSpace),Fe=de(w);X&&ne(w)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,Ce,w.width,w.height):ne(w)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,Ce,w.width,w.height):n.renderbufferStorage(n.RENDERBUFFER,Ce,w.width,w.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ye(C,w){if(w&&w.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,C),!(w.depthTexture&&w.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(w.depthTexture).__webglTexture||w.depthTexture.image.width!==w.width||w.depthTexture.image.height!==w.height)&&(w.depthTexture.image.width=w.width,w.depthTexture.image.height=w.height,w.depthTexture.needsUpdate=!0),H(w.depthTexture,0);let ue=i.get(w.depthTexture).__webglTexture,le=de(w);if(w.depthTexture.format===sr)ne(w)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ue,0);else if(w.depthTexture.format===to)ne(w)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0,le):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ue,0);else throw new Error("Unknown depthTexture format")}function Le(C){let w=i.get(C),X=C.isWebGLCubeRenderTarget===!0;if(C.depthTexture&&!w.__autoAllocateDepthBuffer){if(X)throw new Error("target.depthTexture not supported in Cube render targets");Ye(w.__webglFramebuffer,C)}else if(X){w.__webglDepthbuffer=[];for(let ue=0;ue<6;ue++)t.bindFramebuffer(n.FRAMEBUFFER,w.__webglFramebuffer[ue]),w.__webglDepthbuffer[ue]=n.createRenderbuffer(),Xe(w.__webglDepthbuffer[ue],C,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,w.__webglFramebuffer),w.__webglDepthbuffer=n.createRenderbuffer(),Xe(w.__webglDepthbuffer,C,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function Ze(C,w,X){let ue=i.get(C);w!==void 0&&Ae(ue.__webglFramebuffer,C,C.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),X!==void 0&&Le(C)}function k(C){let w=C.texture,X=i.get(C),ue=i.get(w);C.addEventListener("dispose",F),C.isWebGLMultipleRenderTargets!==!0&&(ue.__webglTexture===void 0&&(ue.__webglTexture=n.createTexture()),ue.__version=w.version,o.memory.textures++);let le=C.isWebGLCubeRenderTarget===!0,oe=C.isWebGLMultipleRenderTargets===!0,Ie=p(C)||a;if(le){X.__webglFramebuffer=[];for(let we=0;we<6;we++)if(a&&w.mipmaps&&w.mipmaps.length>0){X.__webglFramebuffer[we]=[];for(let Ce=0;Ce<w.mipmaps.length;Ce++)X.__webglFramebuffer[we][Ce]=n.createFramebuffer()}else X.__webglFramebuffer[we]=n.createFramebuffer()}else{if(a&&w.mipmaps&&w.mipmaps.length>0){X.__webglFramebuffer=[];for(let we=0;we<w.mipmaps.length;we++)X.__webglFramebuffer[we]=n.createFramebuffer()}else X.__webglFramebuffer=n.createFramebuffer();if(oe)if(s.drawBuffers){let we=C.texture;for(let Ce=0,Fe=we.length;Ce<Fe;Ce++){let je=i.get(we[Ce]);je.__webglTexture===void 0&&(je.__webglTexture=n.createTexture(),o.memory.textures++)}}else console.warn("THREE.WebGLRenderer: WebGLMultipleRenderTargets can only be used with WebGL2 or WEBGL_draw_buffers extension.");if(a&&C.samples>0&&ne(C)===!1){let we=oe?w:[w];X.__webglMultisampledFramebuffer=n.createFramebuffer(),X.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,X.__webglMultisampledFramebuffer);for(let Ce=0;Ce<we.length;Ce++){let Fe=we[Ce];X.__webglColorRenderbuffer[Ce]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,X.__webglColorRenderbuffer[Ce]);let je=r.convert(Fe.format,Fe.colorSpace),ce=r.convert(Fe.type),lt=M(Fe.internalFormat,je,ce,Fe.colorSpace,C.isXRRenderTarget===!0),z=de(C);n.renderbufferStorageMultisample(n.RENDERBUFFER,z,lt,C.width,C.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ce,n.RENDERBUFFER,X.__webglColorRenderbuffer[Ce])}n.bindRenderbuffer(n.RENDERBUFFER,null),C.depthBuffer&&(X.__webglDepthRenderbuffer=n.createRenderbuffer(),Xe(X.__webglDepthRenderbuffer,C,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(le){t.bindTexture(n.TEXTURE_CUBE_MAP,ue.__webglTexture),Z(n.TEXTURE_CUBE_MAP,w,Ie);for(let we=0;we<6;we++)if(a&&w.mipmaps&&w.mipmaps.length>0)for(let Ce=0;Ce<w.mipmaps.length;Ce++)Ae(X.__webglFramebuffer[we][Ce],C,w,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+we,Ce);else Ae(X.__webglFramebuffer[we],C,w,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+we,0);x(w,Ie)&&_(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(oe){let we=C.texture;for(let Ce=0,Fe=we.length;Ce<Fe;Ce++){let je=we[Ce],ce=i.get(je);t.bindTexture(n.TEXTURE_2D,ce.__webglTexture),Z(n.TEXTURE_2D,je,Ie),Ae(X.__webglFramebuffer,C,je,n.COLOR_ATTACHMENT0+Ce,n.TEXTURE_2D,0),x(je,Ie)&&_(n.TEXTURE_2D)}t.unbindTexture()}else{let we=n.TEXTURE_2D;if((C.isWebGL3DRenderTarget||C.isWebGLArrayRenderTarget)&&(a?we=C.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY:console.error("THREE.WebGLTextures: THREE.Data3DTexture and THREE.DataArrayTexture only supported with WebGL2.")),t.bindTexture(we,ue.__webglTexture),Z(we,w,Ie),a&&w.mipmaps&&w.mipmaps.length>0)for(let Ce=0;Ce<w.mipmaps.length;Ce++)Ae(X.__webglFramebuffer[Ce],C,w,n.COLOR_ATTACHMENT0,we,Ce);else Ae(X.__webglFramebuffer,C,w,n.COLOR_ATTACHMENT0,we,0);x(w,Ie)&&_(we),t.unbindTexture()}C.depthBuffer&&Le(C)}function _e(C){let w=p(C)||a,X=C.isWebGLMultipleRenderTargets===!0?C.texture:[C.texture];for(let ue=0,le=X.length;ue<le;ue++){let oe=X[ue];if(x(oe,w)){let Ie=C.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,we=i.get(oe).__webglTexture;t.bindTexture(Ie,we),_(Ie),t.unbindTexture()}}}function te(C){if(a&&C.samples>0&&ne(C)===!1){let w=C.isWebGLMultipleRenderTargets?C.texture:[C.texture],X=C.width,ue=C.height,le=n.COLOR_BUFFER_BIT,oe=[],Ie=C.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,we=i.get(C),Ce=C.isWebGLMultipleRenderTargets===!0;if(Ce)for(let Fe=0;Fe<w.length;Fe++)t.bindFramebuffer(n.FRAMEBUFFER,we.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,we.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,we.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,we.__webglFramebuffer);for(let Fe=0;Fe<w.length;Fe++){oe.push(n.COLOR_ATTACHMENT0+Fe),C.depthBuffer&&oe.push(Ie);let je=we.__ignoreDepthValues!==void 0?we.__ignoreDepthValues:!1;if(je===!1&&(C.depthBuffer&&(le|=n.DEPTH_BUFFER_BIT),C.stencilBuffer&&(le|=n.STENCIL_BUFFER_BIT)),Ce&&n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,we.__webglColorRenderbuffer[Fe]),je===!0&&(n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[Ie]),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[Ie])),Ce){let ce=i.get(w[Fe]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ce,0)}n.blitFramebuffer(0,0,X,ue,0,0,X,ue,le,n.NEAREST),c&&n.invalidateFramebuffer(n.READ_FRAMEBUFFER,oe)}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),Ce)for(let Fe=0;Fe<w.length;Fe++){t.bindFramebuffer(n.FRAMEBUFFER,we.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.RENDERBUFFER,we.__webglColorRenderbuffer[Fe]);let je=i.get(w[Fe]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,we.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Fe,n.TEXTURE_2D,je,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,we.__webglMultisampledFramebuffer)}}function de(C){return Math.min(s.maxSamples,C.samples)}function ne(C){let w=i.get(C);return a&&C.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&w.__useRenderToTexture!==!1}function Ue(C){let w=o.render.frame;h.get(C)!==w&&(h.set(C,w),C.update())}function Te(C,w){let X=C.colorSpace,ue=C.format,le=C.type;return C.isCompressedTexture===!0||C.isVideoTexture===!0||C.format===Qh||X!==is&&X!==Fn&&(wt.getTransfer(X)===Dt?a===!1?e.has("EXT_sRGB")===!0&&ue===Ei?(C.format=Qh,C.minFilter=li,C.generateMipmaps=!1):w=Ul.sRGBToLinear(w):(ue!==Ei||le!==Ts)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",X)),w}this.allocateTextureUnit=T,this.resetTextureUnits=V,this.setTexture2D=H,this.setTexture2DArray=q,this.setTexture3D=Q,this.setTextureCube=$,this.rebindTextures=Ze,this.setupRenderTarget=k,this.updateRenderTargetMipmap=_e,this.updateMultisampleRenderTarget=te,this.setupDepthRenderbuffer=Le,this.setupFrameBufferTexture=Ae,this.useMultisampledRTT=ne}function Ux(n,e,t){let i=t.isWebGL2;function s(r,o=Fn){let a,l=wt.getTransfer(o);if(r===Ts)return n.UNSIGNED_BYTE;if(r===Pp)return n.UNSIGNED_SHORT_4_4_4_4;if(r===Ip)return n.UNSIGNED_SHORT_5_5_5_1;if(r===mg)return n.BYTE;if(r===gg)return n.SHORT;if(r===Gu)return n.UNSIGNED_SHORT;if(r===Cp)return n.INT;if(r===bs)return n.UNSIGNED_INT;if(r===Ms)return n.FLOAT;if(r===Zn)return i?n.HALF_FLOAT:(a=e.get("OES_texture_half_float"),a!==null?a.HALF_FLOAT_OES:null);if(r===yg)return n.ALPHA;if(r===Ei)return n.RGBA;if(r===_g)return n.LUMINANCE;if(r===vg)return n.LUMINANCE_ALPHA;if(r===sr)return n.DEPTH_COMPONENT;if(r===to)return n.DEPTH_STENCIL;if(r===Qh)return a=e.get("EXT_sRGB"),a!==null?a.SRGB_ALPHA_EXT:null;if(r===xg)return n.RED;if(r===Lp)return n.RED_INTEGER;if(r===bg)return n.RG;if(r===Dp)return n.RG_INTEGER;if(r===Up)return n.RGBA_INTEGER;if(r===fh||r===dh||r===ph||r===mh)if(l===Dt)if(a=e.get("WEBGL_compressed_texture_s3tc_srgb"),a!==null){if(r===fh)return a.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(r===dh)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(r===ph)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(r===mh)return a.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(a=e.get("WEBGL_compressed_texture_s3tc"),a!==null){if(r===fh)return a.COMPRESSED_RGB_S3TC_DXT1_EXT;if(r===dh)return a.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(r===ph)return a.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(r===mh)return a.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(r===jf||r===Qf||r===ed||r===td)if(a=e.get("WEBGL_compressed_texture_pvrtc"),a!==null){if(r===jf)return a.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(r===Qf)return a.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(r===ed)return a.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(r===td)return a.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(r===Np)return a=e.get("WEBGL_compressed_texture_etc1"),a!==null?a.COMPRESSED_RGB_ETC1_WEBGL:null;if(r===nd||r===id)if(a=e.get("WEBGL_compressed_texture_etc"),a!==null){if(r===nd)return l===Dt?a.COMPRESSED_SRGB8_ETC2:a.COMPRESSED_RGB8_ETC2;if(r===id)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:a.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(r===sd||r===rd||r===od||r===ad||r===ld||r===cd||r===hd||r===ud||r===fd||r===dd||r===pd||r===md||r===gd||r===yd)if(a=e.get("WEBGL_compressed_texture_astc"),a!==null){if(r===sd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:a.COMPRESSED_RGBA_ASTC_4x4_KHR;if(r===rd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:a.COMPRESSED_RGBA_ASTC_5x4_KHR;if(r===od)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:a.COMPRESSED_RGBA_ASTC_5x5_KHR;if(r===ad)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:a.COMPRESSED_RGBA_ASTC_6x5_KHR;if(r===ld)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:a.COMPRESSED_RGBA_ASTC_6x6_KHR;if(r===cd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:a.COMPRESSED_RGBA_ASTC_8x5_KHR;if(r===hd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:a.COMPRESSED_RGBA_ASTC_8x6_KHR;if(r===ud)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:a.COMPRESSED_RGBA_ASTC_8x8_KHR;if(r===fd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:a.COMPRESSED_RGBA_ASTC_10x5_KHR;if(r===dd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:a.COMPRESSED_RGBA_ASTC_10x6_KHR;if(r===pd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:a.COMPRESSED_RGBA_ASTC_10x8_KHR;if(r===md)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:a.COMPRESSED_RGBA_ASTC_10x10_KHR;if(r===gd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:a.COMPRESSED_RGBA_ASTC_12x10_KHR;if(r===yd)return l===Dt?a.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:a.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(r===gh||r===_d||r===vd)if(a=e.get("EXT_texture_compression_bptc"),a!==null){if(r===gh)return l===Dt?a.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:a.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(r===_d)return a.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(r===vd)return a.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(r===Mg||r===xd||r===bd||r===Md)if(a=e.get("EXT_texture_compression_rgtc"),a!==null){if(r===gh)return a.COMPRESSED_RED_RGTC1_EXT;if(r===xd)return a.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(r===bd)return a.COMPRESSED_RED_GREEN_RGTC2_EXT;if(r===Md)return a.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return r===ir?i?n.UNSIGNED_INT_24_8:(a=e.get("WEBGL_depth_texture"),a!==null?a.UNSIGNED_INT_24_8_WEBGL:null):n[r]!==void 0?n[r]:null}return{convert:s}}var du=class extends Sn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Es=class extends pn{constructor(){super(),this.isGroup=!0,this.type="Group"}},Nx={type:"move"},$o=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Es,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Es,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new v,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new v),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Es,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new v,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new v),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let p=t.getJointPose(y,i),m=this._getHandJoint(c,y);p!==null&&(m.matrix.fromArray(p.transform.matrix),m.matrix.decompose(m.position,m.rotation,m.scale),m.matrixWorldNeedsUpdate=!0,m.jointRadius=p.radius),m.visible=p!==null}let h=c.joints["index-finger-tip"],u=c.joints["thumb-tip"],f=h.position.distanceTo(u.position),d=.02,g=.005;c.inputState.pinching&&f>d+g?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&f<=d-g&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else l!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(Nx)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Es;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},pu=class extends Fi{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,h=null,u=null,f=null,d=null,g=null,y=t.getContextAttributes(),p=null,m=null,x=[],_=[],M=new j,U=null,I=new Sn;I.layers.enable(1),I.viewport=new Ht;let A=new Sn;A.layers.enable(2),A.viewport=new Ht;let F=[I,A],S=new du;S.layers.enable(1),S.layers.enable(2);let b=null,D=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(Z){let ie=x[Z];return ie===void 0&&(ie=new $o,x[Z]=ie),ie.getTargetRaySpace()},this.getControllerGrip=function(Z){let ie=x[Z];return ie===void 0&&(ie=new $o,x[Z]=ie),ie.getGripSpace()},this.getHand=function(Z){let ie=x[Z];return ie===void 0&&(ie=new $o,x[Z]=ie),ie.getHandSpace()};function L(Z){let ie=_.indexOf(Z.inputSource);if(ie===-1)return;let Ee=x[ie];Ee!==void 0&&(Ee.update(Z.inputSource,Z.frame,c||o),Ee.dispatchEvent({type:Z.type,data:Z.inputSource}))}function V(){s.removeEventListener("select",L),s.removeEventListener("selectstart",L),s.removeEventListener("selectend",L),s.removeEventListener("squeeze",L),s.removeEventListener("squeezestart",L),s.removeEventListener("squeezeend",L),s.removeEventListener("end",V),s.removeEventListener("inputsourceschange",T);for(let Z=0;Z<x.length;Z++){let ie=_[Z];ie!==null&&(_[Z]=null,x[Z].disconnect(ie))}b=null,D=null,e.setRenderTarget(p),d=null,f=null,u=null,s=null,m=null,pe.stop(),i.isPresenting=!1,e.setPixelRatio(U),e.setSize(M.width,M.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(Z){r=Z,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(Z){a=Z,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(Z){c=Z},this.getBaseLayer=function(){return f!==null?f:d},this.getBinding=function(){return u},this.getFrame=function(){return g},this.getSession=function(){return s},this.setSession=async function(Z){if(s=Z,s!==null){if(p=e.getRenderTarget(),s.addEventListener("select",L),s.addEventListener("selectstart",L),s.addEventListener("selectend",L),s.addEventListener("squeeze",L),s.addEventListener("squeezestart",L),s.addEventListener("squeezeend",L),s.addEventListener("end",V),s.addEventListener("inputsourceschange",T),y.xrCompatible!==!0&&await t.makeXRCompatible(),U=e.getPixelRatio(),e.getSize(M),s.renderState.layers===void 0||e.capabilities.isWebGL2===!1){let ie={antialias:s.renderState.layers===void 0?y.antialias:!0,alpha:!0,depth:y.depth,stencil:y.stencil,framebufferScaleFactor:r};d=new XRWebGLLayer(s,t,ie),s.updateRenderState({baseLayer:d}),e.setPixelRatio(1),e.setSize(d.framebufferWidth,d.framebufferHeight,!1),m=new dn(d.framebufferWidth,d.framebufferHeight,{format:Ei,type:Ts,colorSpace:e.outputColorSpace,stencilBuffer:y.stencil})}else{let ie=null,Ee=null,Re=null;y.depth&&(Re=y.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,ie=y.stencil?to:sr,Ee=y.stencil?ir:bs);let Ae={colorFormat:t.RGBA8,depthFormat:Re,scaleFactor:r};u=new XRWebGLBinding(s,t),f=u.createProjectionLayer(Ae),s.updateRenderState({layers:[f]}),e.setPixelRatio(1),e.setSize(f.textureWidth,f.textureHeight,!1),m=new dn(f.textureWidth,f.textureHeight,{format:Ei,type:Ts,depthTexture:new Vl(f.textureWidth,f.textureHeight,Ee,void 0,void 0,void 0,void 0,void 0,void 0,ie),stencilBuffer:y.stencil,colorSpace:e.outputColorSpace,samples:y.antialias?4:0});let Xe=e.properties.get(m);Xe.__ignoreDepthValues=f.ignoreDepthValues}m.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),pe.setContext(s),pe.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode};function T(Z){for(let ie=0;ie<Z.removed.length;ie++){let Ee=Z.removed[ie],Re=_.indexOf(Ee);Re>=0&&(_[Re]=null,x[Re].disconnect(Ee))}for(let ie=0;ie<Z.added.length;ie++){let Ee=Z.added[ie],Re=_.indexOf(Ee);if(Re===-1){for(let Xe=0;Xe<x.length;Xe++)if(Xe>=_.length){_.push(Ee),Re=Xe;break}else if(_[Xe]===null){_[Xe]=Ee,Re=Xe;break}if(Re===-1)break}let Ae=x[Re];Ae&&Ae.connect(Ee)}}let N=new v,H=new v;function q(Z,ie,Ee){N.setFromMatrixPosition(ie.matrixWorld),H.setFromMatrixPosition(Ee.matrixWorld);let Re=N.distanceTo(H),Ae=ie.projectionMatrix.elements,Xe=Ee.projectionMatrix.elements,Ye=Ae[14]/(Ae[10]-1),Le=Ae[14]/(Ae[10]+1),Ze=(Ae[9]+1)/Ae[5],k=(Ae[9]-1)/Ae[5],_e=(Ae[8]-1)/Ae[0],te=(Xe[8]+1)/Xe[0],de=Ye*_e,ne=Ye*te,Ue=Re/(-_e+te),Te=Ue*-_e;ie.matrixWorld.decompose(Z.position,Z.quaternion,Z.scale),Z.translateX(Te),Z.translateZ(Ue),Z.matrixWorld.compose(Z.position,Z.quaternion,Z.scale),Z.matrixWorldInverse.copy(Z.matrixWorld).invert();let C=Ye+Ue,w=Le+Ue,X=de-Te,ue=ne+(Re-Te),le=Ze*Le/w*C,oe=k*Le/w*C;Z.projectionMatrix.makePerspective(X,ue,le,oe,C,w),Z.projectionMatrixInverse.copy(Z.projectionMatrix).invert()}function Q(Z,ie){ie===null?Z.matrixWorld.copy(Z.matrix):Z.matrixWorld.multiplyMatrices(ie.matrixWorld,Z.matrix),Z.matrixWorldInverse.copy(Z.matrixWorld).invert()}this.updateCamera=function(Z){if(s===null)return;S.near=A.near=I.near=Z.near,S.far=A.far=I.far=Z.far,(b!==S.near||D!==S.far)&&(s.updateRenderState({depthNear:S.near,depthFar:S.far}),b=S.near,D=S.far);let ie=Z.parent,Ee=S.cameras;Q(S,ie);for(let Re=0;Re<Ee.length;Re++)Q(Ee[Re],ie);Ee.length===2?q(S,I,A):S.projectionMatrix.copy(I.projectionMatrix),$(Z,S,ie)};function $(Z,ie,Ee){Ee===null?Z.matrix.copy(ie.matrixWorld):(Z.matrix.copy(Ee.matrixWorld),Z.matrix.invert(),Z.matrix.multiply(ie.matrixWorld)),Z.matrix.decompose(Z.position,Z.quaternion,Z.scale),Z.updateMatrixWorld(!0),Z.projectionMatrix.copy(ie.projectionMatrix),Z.projectionMatrixInverse.copy(ie.projectionMatrixInverse),Z.isPerspectiveCamera&&(Z.fov=na*2*Math.atan(1/Z.projectionMatrix.elements[5]),Z.zoom=1)}this.getCamera=function(){return S},this.getFoveation=function(){if(!(f===null&&d===null))return l},this.setFoveation=function(Z){l=Z,f!==null&&(f.fixedFoveation=Z),d!==null&&d.fixedFoveation!==void 0&&(d.fixedFoveation=Z)};let re=null;function ae(Z,ie){if(h=ie.getViewerPose(c||o),g=ie,h!==null){let Ee=h.views;d!==null&&(e.setRenderTargetFramebuffer(m,d.framebuffer),e.setRenderTarget(m));let Re=!1;Ee.length!==S.cameras.length&&(S.cameras.length=0,Re=!0);for(let Ae=0;Ae<Ee.length;Ae++){let Xe=Ee[Ae],Ye=null;if(d!==null)Ye=d.getViewport(Xe);else{let Ze=u.getViewSubImage(f,Xe);Ye=Ze.viewport,Ae===0&&(e.setRenderTargetTextures(m,Ze.colorTexture,f.ignoreDepthValues?void 0:Ze.depthStencilTexture),e.setRenderTarget(m))}let Le=F[Ae];Le===void 0&&(Le=new Sn,Le.layers.enable(Ae),Le.viewport=new Ht,F[Ae]=Le),Le.matrix.fromArray(Xe.transform.matrix),Le.matrix.decompose(Le.position,Le.quaternion,Le.scale),Le.projectionMatrix.fromArray(Xe.projectionMatrix),Le.projectionMatrixInverse.copy(Le.projectionMatrix).invert(),Le.viewport.set(Ye.x,Ye.y,Ye.width,Ye.height),Ae===0&&(S.matrix.copy(Le.matrix),S.matrix.decompose(S.position,S.quaternion,S.scale)),Re===!0&&S.cameras.push(Le)}}for(let Ee=0;Ee<x.length;Ee++){let Re=_[Ee],Ae=x[Ee];Re!==null&&Ae!==void 0&&Ae.update(Re,ie,c||o)}re&&re(Z,ie),ie.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ie}),g=null}let pe=new Vp;pe.setAnimationLoop(ae),this.setAnimationLoop=function(Z){re=Z},this.dispose=function(){}}};function zx(n,e){function t(p,m){p.matrixAutoUpdate===!0&&p.updateMatrix(),m.value.copy(p.matrix)}function i(p,m){m.color.getRGB(p.fogColor.value,Hp(n)),m.isFog?(p.fogNear.value=m.near,p.fogFar.value=m.far):m.isFogExp2&&(p.fogDensity.value=m.density)}function s(p,m,x,_,M){m.isMeshBasicMaterial||m.isMeshLambertMaterial?r(p,m):m.isMeshToonMaterial?(r(p,m),u(p,m)):m.isMeshPhongMaterial?(r(p,m),h(p,m)):m.isMeshStandardMaterial?(r(p,m),f(p,m),m.isMeshPhysicalMaterial&&d(p,m,M)):m.isMeshMatcapMaterial?(r(p,m),g(p,m)):m.isMeshDepthMaterial?r(p,m):m.isMeshDistanceMaterial?(r(p,m),y(p,m)):m.isMeshNormalMaterial?r(p,m):m.isLineBasicMaterial?(o(p,m),m.isLineDashedMaterial&&a(p,m)):m.isPointsMaterial?l(p,m,x,_):m.isSpriteMaterial?c(p,m):m.isShadowMaterial?(p.color.value.copy(m.color),p.opacity.value=m.opacity):m.isShaderMaterial&&(m.uniformsNeedUpdate=!1)}function r(p,m){p.opacity.value=m.opacity,m.color&&p.diffuse.value.copy(m.color),m.emissive&&p.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity),m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.bumpMap&&(p.bumpMap.value=m.bumpMap,t(m.bumpMap,p.bumpMapTransform),p.bumpScale.value=m.bumpScale,m.side===sn&&(p.bumpScale.value*=-1)),m.normalMap&&(p.normalMap.value=m.normalMap,t(m.normalMap,p.normalMapTransform),p.normalScale.value.copy(m.normalScale),m.side===sn&&p.normalScale.value.negate()),m.displacementMap&&(p.displacementMap.value=m.displacementMap,t(m.displacementMap,p.displacementMapTransform),p.displacementScale.value=m.displacementScale,p.displacementBias.value=m.displacementBias),m.emissiveMap&&(p.emissiveMap.value=m.emissiveMap,t(m.emissiveMap,p.emissiveMapTransform)),m.specularMap&&(p.specularMap.value=m.specularMap,t(m.specularMap,p.specularMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest);let x=e.get(m).envMap;if(x&&(p.envMap.value=x,p.flipEnvMap.value=x.isCubeTexture&&x.isRenderTargetTexture===!1?-1:1,p.reflectivity.value=m.reflectivity,p.ior.value=m.ior,p.refractionRatio.value=m.refractionRatio),m.lightMap){p.lightMap.value=m.lightMap;let _=n._useLegacyLights===!0?Math.PI:1;p.lightMapIntensity.value=m.lightMapIntensity*_,t(m.lightMap,p.lightMapTransform)}m.aoMap&&(p.aoMap.value=m.aoMap,p.aoMapIntensity.value=m.aoMapIntensity,t(m.aoMap,p.aoMapTransform))}function o(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform))}function a(p,m){p.dashSize.value=m.dashSize,p.totalSize.value=m.dashSize+m.gapSize,p.scale.value=m.scale}function l(p,m,x,_){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.size.value=m.size*x,p.scale.value=_*.5,m.map&&(p.map.value=m.map,t(m.map,p.uvTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function c(p,m){p.diffuse.value.copy(m.color),p.opacity.value=m.opacity,p.rotation.value=m.rotation,m.map&&(p.map.value=m.map,t(m.map,p.mapTransform)),m.alphaMap&&(p.alphaMap.value=m.alphaMap,t(m.alphaMap,p.alphaMapTransform)),m.alphaTest>0&&(p.alphaTest.value=m.alphaTest)}function h(p,m){p.specular.value.copy(m.specular),p.shininess.value=Math.max(m.shininess,1e-4)}function u(p,m){m.gradientMap&&(p.gradientMap.value=m.gradientMap)}function f(p,m){p.metalness.value=m.metalness,m.metalnessMap&&(p.metalnessMap.value=m.metalnessMap,t(m.metalnessMap,p.metalnessMapTransform)),p.roughness.value=m.roughness,m.roughnessMap&&(p.roughnessMap.value=m.roughnessMap,t(m.roughnessMap,p.roughnessMapTransform)),e.get(m).envMap&&(p.envMapIntensity.value=m.envMapIntensity)}function d(p,m,x){p.ior.value=m.ior,m.sheen>0&&(p.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen),p.sheenRoughness.value=m.sheenRoughness,m.sheenColorMap&&(p.sheenColorMap.value=m.sheenColorMap,t(m.sheenColorMap,p.sheenColorMapTransform)),m.sheenRoughnessMap&&(p.sheenRoughnessMap.value=m.sheenRoughnessMap,t(m.sheenRoughnessMap,p.sheenRoughnessMapTransform))),m.clearcoat>0&&(p.clearcoat.value=m.clearcoat,p.clearcoatRoughness.value=m.clearcoatRoughness,m.clearcoatMap&&(p.clearcoatMap.value=m.clearcoatMap,t(m.clearcoatMap,p.clearcoatMapTransform)),m.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=m.clearcoatRoughnessMap,t(m.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),m.clearcoatNormalMap&&(p.clearcoatNormalMap.value=m.clearcoatNormalMap,t(m.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(m.clearcoatNormalScale),m.side===sn&&p.clearcoatNormalScale.value.negate())),m.iridescence>0&&(p.iridescence.value=m.iridescence,p.iridescenceIOR.value=m.iridescenceIOR,p.iridescenceThicknessMinimum.value=m.iridescenceThicknessRange[0],p.iridescenceThicknessMaximum.value=m.iridescenceThicknessRange[1],m.iridescenceMap&&(p.iridescenceMap.value=m.iridescenceMap,t(m.iridescenceMap,p.iridescenceMapTransform)),m.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=m.iridescenceThicknessMap,t(m.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),m.transmission>0&&(p.transmission.value=m.transmission,p.transmissionSamplerMap.value=x.texture,p.transmissionSamplerSize.value.set(x.width,x.height),m.transmissionMap&&(p.transmissionMap.value=m.transmissionMap,t(m.transmissionMap,p.transmissionMapTransform)),p.thickness.value=m.thickness,m.thicknessMap&&(p.thicknessMap.value=m.thicknessMap,t(m.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=m.attenuationDistance,p.attenuationColor.value.copy(m.attenuationColor)),m.anisotropy>0&&(p.anisotropyVector.value.set(m.anisotropy*Math.cos(m.anisotropyRotation),m.anisotropy*Math.sin(m.anisotropyRotation)),m.anisotropyMap&&(p.anisotropyMap.value=m.anisotropyMap,t(m.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=m.specularIntensity,p.specularColor.value.copy(m.specularColor),m.specularColorMap&&(p.specularColorMap.value=m.specularColorMap,t(m.specularColorMap,p.specularColorMapTransform)),m.specularIntensityMap&&(p.specularIntensityMap.value=m.specularIntensityMap,t(m.specularIntensityMap,p.specularIntensityMapTransform))}function g(p,m){m.matcap&&(p.matcap.value=m.matcap)}function y(p,m){let x=e.get(m).light;p.referencePosition.value.setFromMatrixPosition(x.matrixWorld),p.nearDistance.value=x.shadow.camera.near,p.farDistance.value=x.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function Ox(n,e,t,i){let s={},r={},o=[],a=t.isWebGL2?n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS):0;function l(x,_){let M=_.program;i.uniformBlockBinding(x,M)}function c(x,_){let M=s[x.id];M===void 0&&(g(x),M=h(x),s[x.id]=M,x.addEventListener("dispose",p));let U=_.program;i.updateUBOMapping(x,U);let I=e.render.frame;r[x.id]!==I&&(f(x),r[x.id]=I)}function h(x){let _=u();x.__bindingPointIndex=_;let M=n.createBuffer(),U=x.__size,I=x.usage;return n.bindBuffer(n.UNIFORM_BUFFER,M),n.bufferData(n.UNIFORM_BUFFER,U,I),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,M),M}function u(){for(let x=0;x<a;x++)if(o.indexOf(x)===-1)return o.push(x),x;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function f(x){let _=s[x.id],M=x.uniforms,U=x.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let I=0,A=M.length;I<A;I++){let F=Array.isArray(M[I])?M[I]:[M[I]];for(let S=0,b=F.length;S<b;S++){let D=F[S];if(d(D,I,S,U)===!0){let L=D.__offset,V=Array.isArray(D.value)?D.value:[D.value],T=0;for(let N=0;N<V.length;N++){let H=V[N],q=y(H);typeof H=="number"||typeof H=="boolean"?(D.__data[0]=H,n.bufferSubData(n.UNIFORM_BUFFER,L+T,D.__data)):H.isMatrix3?(D.__data[0]=H.elements[0],D.__data[1]=H.elements[1],D.__data[2]=H.elements[2],D.__data[3]=0,D.__data[4]=H.elements[3],D.__data[5]=H.elements[4],D.__data[6]=H.elements[5],D.__data[7]=0,D.__data[8]=H.elements[6],D.__data[9]=H.elements[7],D.__data[10]=H.elements[8],D.__data[11]=0):(H.toArray(D.__data,T),T+=q.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,L,D.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function d(x,_,M,U){let I=x.value,A=_+"_"+M;if(U[A]===void 0)return typeof I=="number"||typeof I=="boolean"?U[A]=I:U[A]=I.clone(),!0;{let F=U[A];if(typeof I=="number"||typeof I=="boolean"){if(F!==I)return U[A]=I,!0}else if(F.equals(I)===!1)return F.copy(I),!0}return!1}function g(x){let _=x.uniforms,M=0,U=16;for(let A=0,F=_.length;A<F;A++){let S=Array.isArray(_[A])?_[A]:[_[A]];for(let b=0,D=S.length;b<D;b++){let L=S[b],V=Array.isArray(L.value)?L.value:[L.value];for(let T=0,N=V.length;T<N;T++){let H=V[T],q=y(H),Q=M%U;Q!==0&&U-Q<q.boundary&&(M+=U-Q),L.__data=new Float32Array(q.storage/Float32Array.BYTES_PER_ELEMENT),L.__offset=M,M+=q.storage}}}let I=M%U;return I>0&&(M+=U-I),x.__size=M,x.__cache={},this}function y(x){let _={boundary:0,storage:0};return typeof x=="number"||typeof x=="boolean"?(_.boundary=4,_.storage=4):x.isVector2?(_.boundary=8,_.storage=8):x.isVector3||x.isColor?(_.boundary=16,_.storage=12):x.isVector4?(_.boundary=16,_.storage=16):x.isMatrix3?(_.boundary=48,_.storage=48):x.isMatrix4?(_.boundary=64,_.storage=64):x.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",x),_}function p(x){let _=x.target;_.removeEventListener("dispose",p);let M=o.indexOf(_.__bindingPointIndex);o.splice(M,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function m(){for(let x in s)n.deleteBuffer(s[x]);o=[],s={},r={}}return{bind:l,update:c,dispose:m}}var ra=class{constructor(e={}){let{canvas:t=Yg(),context:i=null,depth:s=!0,stencil:r=!0,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:u=!1}=e;this.isWebGLRenderer=!0;let f;i!==null?f=i.getContextAttributes().alpha:f=o;let d=new Uint32Array(4),g=new Int32Array(4),y=null,p=null,m=[],x=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Jt,this._useLegacyLights=!1,this.toneMapping=ws,this.toneMappingExposure=1;let _=this,M=!1,U=0,I=0,A=null,F=-1,S=null,b=new Ht,D=new Ht,L=null,V=new ge(0),T=0,N=t.width,H=t.height,q=1,Q=null,$=null,re=new Ht(0,0,N,H),ae=new Ht(0,0,N,H),pe=!1,Z=new sa,ie=!1,Ee=!1,Re=null,Ae=new bt,Xe=new j,Ye=new v,Le={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};function Ze(){return A===null?q:1}let k=i;function _e(P,W){for(let J=0;J<P.length;J++){let K=P[J],Y=t.getContext(K,W);if(Y!==null)return Y}return null}try{let P={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:u};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${Ou}`),t.addEventListener("webglcontextlost",be,!1),t.addEventListener("webglcontextrestored",B,!1),t.addEventListener("webglcontextcreationerror",ve,!1),k===null){let W=["webgl2","webgl","experimental-webgl"];if(_.isWebGL1Renderer===!0&&W.shift(),k=_e(W,P),k===null)throw _e(W)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}typeof WebGLRenderingContext<"u"&&k instanceof WebGLRenderingContext&&console.warn("THREE.WebGLRenderer: WebGL 1 support was deprecated in r153 and will be removed in r163."),k.getShaderPrecisionFormat===void 0&&(k.getShaderPrecisionFormat=function(){return{rangeMin:1,rangeMax:1,precision:1}})}catch(P){throw console.error("THREE.WebGLRenderer: "+P.message),P}let te,de,ne,Ue,Te,C,w,X,ue,le,oe,Ie,we,Ce,Fe,je,ce,lt,z,he,Me,me,Ne,ct;function gt(){te=new nv(k),de=new K_(k,te,e),te.init(de),me=new Ux(k,te,de),ne=new Lx(k,te,de),Ue=new rv(k),Te=new xx,C=new Dx(k,te,ne,Te,de,me,Ue),w=new j_(_),X=new tv(_),ue=new dy(k,de),Ne=new Z_(k,te,ue,de),le=new iv(k,ue,Ue,Ne),oe=new cv(k,le,ue,Ue),z=new lv(k,de,C),je=new $_(Te),Ie=new vx(_,w,X,te,de,Ne,je),we=new zx(_,Te),Ce=new Mx,Fe=new Rx(te,de),lt=new Y_(_,w,X,ne,oe,f,l),ce=new Ix(_,oe,de),ct=new Ox(k,Ue,de,ne),he=new J_(k,te,Ue,de),Me=new sv(k,te,Ue,de),Ue.programs=Ie.programs,_.capabilities=de,_.extensions=te,_.properties=Te,_.renderLists=Ce,_.shadowMap=ce,_.state=ne,_.info=Ue}gt();let ot=new pu(_,k);this.xr=ot,this.getContext=function(){return k},this.getContextAttributes=function(){return k.getContextAttributes()},this.forceContextLoss=function(){let P=te.get("WEBGL_lose_context");P&&P.loseContext()},this.forceContextRestore=function(){let P=te.get("WEBGL_lose_context");P&&P.restoreContext()},this.getPixelRatio=function(){return q},this.setPixelRatio=function(P){P!==void 0&&(q=P,this.setSize(N,H,!1))},this.getSize=function(P){return P.set(N,H)},this.setSize=function(P,W,J=!0){if(ot.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}N=P,H=W,t.width=Math.floor(P*q),t.height=Math.floor(W*q),J===!0&&(t.style.width=P+"px",t.style.height=W+"px"),this.setViewport(0,0,P,W)},this.getDrawingBufferSize=function(P){return P.set(N*q,H*q).floor()},this.setDrawingBufferSize=function(P,W,J){N=P,H=W,q=J,t.width=Math.floor(P*J),t.height=Math.floor(W*J),this.setViewport(0,0,P,W)},this.getCurrentViewport=function(P){return P.copy(b)},this.getViewport=function(P){return P.copy(re)},this.setViewport=function(P,W,J,K){P.isVector4?re.set(P.x,P.y,P.z,P.w):re.set(P,W,J,K),ne.viewport(b.copy(re).multiplyScalar(q).floor())},this.getScissor=function(P){return P.copy(ae)},this.setScissor=function(P,W,J,K){P.isVector4?ae.set(P.x,P.y,P.z,P.w):ae.set(P,W,J,K),ne.scissor(D.copy(ae).multiplyScalar(q).floor())},this.getScissorTest=function(){return pe},this.setScissorTest=function(P){ne.setScissorTest(pe=P)},this.setOpaqueSort=function(P){Q=P},this.setTransparentSort=function(P){$=P},this.getClearColor=function(P){return P.copy(lt.getClearColor())},this.setClearColor=function(){lt.setClearColor.apply(lt,arguments)},this.getClearAlpha=function(){return lt.getClearAlpha()},this.setClearAlpha=function(){lt.setClearAlpha.apply(lt,arguments)},this.clear=function(P=!0,W=!0,J=!0){let K=0;if(P){let Y=!1;if(A!==null){let Pe=A.texture.format;Y=Pe===Up||Pe===Dp||Pe===Lp}if(Y){let Pe=A.texture.type,Oe=Pe===Ts||Pe===bs||Pe===Gu||Pe===ir||Pe===Pp||Pe===Ip,qe=lt.getClearColor(),Je=lt.getClearAlpha(),at=qe.r,Qe=qe.g,nt=qe.b;Oe?(d[0]=at,d[1]=Qe,d[2]=nt,d[3]=Je,k.clearBufferuiv(k.COLOR,0,d)):(g[0]=at,g[1]=Qe,g[2]=nt,g[3]=Je,k.clearBufferiv(k.COLOR,0,g))}else K|=k.COLOR_BUFFER_BIT}W&&(K|=k.DEPTH_BUFFER_BIT),J&&(K|=k.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),k.clear(K)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",be,!1),t.removeEventListener("webglcontextrestored",B,!1),t.removeEventListener("webglcontextcreationerror",ve,!1),Ce.dispose(),Fe.dispose(),Te.dispose(),w.dispose(),X.dispose(),oe.dispose(),Ne.dispose(),ct.dispose(),Ie.dispose(),ot.dispose(),ot.removeEventListener("sessionstart",Pn),ot.removeEventListener("sessionend",Nt),Re&&(Re.dispose(),Re=null),In.stop()};function be(P){P.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),M=!0}function B(){console.log("THREE.WebGLRenderer: Context Restored."),M=!1;let P=Ue.autoReset,W=ce.enabled,J=ce.autoUpdate,K=ce.needsUpdate,Y=ce.type;gt(),Ue.autoReset=P,ce.enabled=W,ce.autoUpdate=J,ce.needsUpdate=K,ce.type=Y}function ve(P){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",P.statusMessage)}function xe(P){let W=P.target;W.removeEventListener("dispose",xe),Ge(W)}function Ge(P){ze(P),Te.remove(P)}function ze(P){let W=Te.get(P).programs;W!==void 0&&(W.forEach(function(J){Ie.releaseProgram(J)}),P.isShaderMaterial&&Ie.releaseShaderCache(P))}this.renderBufferDirect=function(P,W,J,K,Y,Pe){W===null&&(W=Le);let Oe=Y.isMesh&&Y.matrixWorld.determinant()<0,qe=zm(P,W,J,K,Y);ne.setMaterial(K,Oe);let Je=J.index,at=1;if(K.wireframe===!0){if(Je=le.getWireframeAttribute(J),Je===void 0)return;at=2}let Qe=J.drawRange,nt=J.attributes.position,Kt=Qe.start*at,Wn=(Qe.start+Qe.count)*at;Pe!==null&&(Kt=Math.max(Kt,Pe.start*at),Wn=Math.min(Wn,(Pe.start+Pe.count)*at)),Je!==null?(Kt=Math.max(Kt,0),Wn=Math.min(Wn,Je.count)):nt!=null&&(Kt=Math.max(Kt,0),Wn=Math.min(Wn,nt.count));let un=Wn-Kt;if(un<0||un===1/0)return;Ne.setup(Y,K,qe,J,Je);let Ji,Gt=he;if(Je!==null&&(Ji=ue.get(Je),Gt=Me,Gt.setIndex(Ji)),Y.isMesh)K.wireframe===!0?(ne.setLineWidth(K.wireframeLinewidth*Ze()),Gt.setMode(k.LINES)):Gt.setMode(k.TRIANGLES);else if(Y.isLine){let ht=K.linewidth;ht===void 0&&(ht=1),ne.setLineWidth(ht*Ze()),Y.isLineSegments?Gt.setMode(k.LINES):Y.isLineLoop?Gt.setMode(k.LINE_LOOP):Gt.setMode(k.LINE_STRIP)}else Y.isPoints?Gt.setMode(k.POINTS):Y.isSprite&&Gt.setMode(k.TRIANGLES);if(Y.isBatchedMesh)Gt.renderMultiDraw(Y._multiDrawStarts,Y._multiDrawCounts,Y._multiDrawCount);else if(Y.isInstancedMesh)Gt.renderInstances(Kt,un,Y.count);else if(J.isInstancedBufferGeometry){let ht=J._maxInstanceCount!==void 0?J._maxInstanceCount:1/0,ah=Math.min(J.instanceCount,ht);Gt.renderInstances(Kt,un,ah)}else Gt.render(Kt,un)};function xt(P,W,J){P.transparent===!0&&P.side===vt&&P.forceSinglePass===!1?(P.side=sn,P.needsUpdate=!0,Za(P,W,J),P.side=zi,P.needsUpdate=!0,Za(P,W,J),P.side=vt):Za(P,W,J)}this.compile=function(P,W,J=null){J===null&&(J=P),p=Fe.get(J),p.init(),x.push(p),J.traverseVisible(function(Y){Y.isLight&&Y.layers.test(W.layers)&&(p.pushLight(Y),Y.castShadow&&p.pushShadow(Y))}),P!==J&&P.traverseVisible(function(Y){Y.isLight&&Y.layers.test(W.layers)&&(p.pushLight(Y),Y.castShadow&&p.pushShadow(Y))}),p.setupLights(_._useLegacyLights);let K=new Set;return P.traverse(function(Y){let Pe=Y.material;if(Pe)if(Array.isArray(Pe))for(let Oe=0;Oe<Pe.length;Oe++){let qe=Pe[Oe];xt(qe,J,Y),K.add(qe)}else xt(Pe,J,Y),K.add(Pe)}),x.pop(),p=null,K},this.compileAsync=function(P,W,J=null){let K=this.compile(P,W,J);return new Promise(Y=>{function Pe(){if(K.forEach(function(Oe){Te.get(Oe).currentProgram.isReady()&&K.delete(Oe)}),K.size===0){Y(P);return}setTimeout(Pe,10)}te.get("KHR_parallel_shader_compile")!==null?Pe():setTimeout(Pe,10)})};let St=null;function hn(P){St&&St(P)}function Pn(){In.stop()}function Nt(){In.start()}let In=new Vp;In.setAnimationLoop(hn),typeof self<"u"&&In.setContext(self),this.setAnimationLoop=function(P){St=P,ot.setAnimationLoop(P),P===null?In.stop():In.start()},ot.addEventListener("sessionstart",Pn),ot.addEventListener("sessionend",Nt),this.render=function(P,W){if(W!==void 0&&W.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(M===!0)return;P.matrixWorldAutoUpdate===!0&&P.updateMatrixWorld(),W.parent===null&&W.matrixWorldAutoUpdate===!0&&W.updateMatrixWorld(),ot.enabled===!0&&ot.isPresenting===!0&&(ot.cameraAutoUpdate===!0&&ot.updateCamera(W),W=ot.getCamera()),P.isScene===!0&&P.onBeforeRender(_,P,W,A),p=Fe.get(P,x.length),p.init(),x.push(p),Ae.multiplyMatrices(W.projectionMatrix,W.matrixWorldInverse),Z.setFromProjectionMatrix(Ae),Ee=this.localClippingEnabled,ie=je.init(this.clippingPlanes,Ee),y=Ce.get(P,m.length),y.init(),m.push(y),Ii(P,W,0,_.sortObjects),y.finish(),_.sortObjects===!0&&y.sort(Q,$),this.info.render.frame++,ie===!0&&je.beginShadows();let J=p.state.shadowsArray;if(ce.render(J,P,W),ie===!0&&je.endShadows(),this.info.autoReset===!0&&this.info.reset(),lt.render(y,P),p.setupLights(_._useLegacyLights),W.isArrayCamera){let K=W.cameras;for(let Y=0,Pe=K.length;Y<Pe;Y++){let Oe=K[Y];Bf(y,P,Oe,Oe.viewport)}}else Bf(y,P,W);A!==null&&(C.updateMultisampleRenderTarget(A),C.updateRenderTargetMipmap(A)),P.isScene===!0&&P.onAfterRender(_,P,W),Ne.resetDefaultState(),F=-1,S=null,x.pop(),x.length>0?p=x[x.length-1]:p=null,m.pop(),m.length>0?y=m[m.length-1]:y=null};function Ii(P,W,J,K){if(P.visible===!1)return;if(P.layers.test(W.layers)){if(P.isGroup)J=P.renderOrder;else if(P.isLOD)P.autoUpdate===!0&&P.update(W);else if(P.isLight)p.pushLight(P),P.castShadow&&p.pushShadow(P);else if(P.isSprite){if(!P.frustumCulled||Z.intersectsSprite(P)){K&&Ye.setFromMatrixPosition(P.matrixWorld).applyMatrix4(Ae);let Oe=oe.update(P),qe=P.material;qe.visible&&y.push(P,Oe,qe,J,Ye.z,null)}}else if((P.isMesh||P.isLine||P.isPoints)&&(!P.frustumCulled||Z.intersectsObject(P))){let Oe=oe.update(P),qe=P.material;if(K&&(P.boundingSphere!==void 0?(P.boundingSphere===null&&P.computeBoundingSphere(),Ye.copy(P.boundingSphere.center)):(Oe.boundingSphere===null&&Oe.computeBoundingSphere(),Ye.copy(Oe.boundingSphere.center)),Ye.applyMatrix4(P.matrixWorld).applyMatrix4(Ae)),Array.isArray(qe)){let Je=Oe.groups;for(let at=0,Qe=Je.length;at<Qe;at++){let nt=Je[at],Kt=qe[nt.materialIndex];Kt&&Kt.visible&&y.push(P,Oe,Kt,J,Ye.z,nt)}}else qe.visible&&y.push(P,Oe,qe,J,Ye.z,null)}}let Pe=P.children;for(let Oe=0,qe=Pe.length;Oe<qe;Oe++)Ii(Pe[Oe],W,J,K)}function Bf(P,W,J,K){let Y=P.opaque,Pe=P.transmissive,Oe=P.transparent;p.setupLightsView(J),ie===!0&&je.setGlobalState(_.clippingPlanes,J),Pe.length>0&&Nm(Y,Pe,W,J),K&&ne.viewport(b.copy(K)),Y.length>0&&Ya(Y,W,J),Pe.length>0&&Ya(Pe,W,J),Oe.length>0&&Ya(Oe,W,J),ne.buffers.depth.setTest(!0),ne.buffers.depth.setMask(!0),ne.buffers.color.setMask(!0),ne.setPolygonOffset(!1)}function Nm(P,W,J,K){if((J.isScene===!0?J.overrideMaterial:null)!==null)return;let Pe=de.isWebGL2;Re===null&&(Re=new dn(1,1,{generateMipmaps:!0,type:te.has("EXT_color_buffer_half_float")?Zn:Ts,minFilter:ta,samples:Pe?4:0})),_.getDrawingBufferSize(Xe),Pe?Re.setSize(Xe.x,Xe.y):Re.setSize(Ll(Xe.x),Ll(Xe.y));let Oe=_.getRenderTarget();_.setRenderTarget(Re),_.getClearColor(V),T=_.getClearAlpha(),T<1&&_.setClearColor(16777215,.5),_.clear();let qe=_.toneMapping;_.toneMapping=ws,Ya(P,J,K),C.updateMultisampleRenderTarget(Re),C.updateRenderTargetMipmap(Re);let Je=!1;for(let at=0,Qe=W.length;at<Qe;at++){let nt=W[at],Kt=nt.object,Wn=nt.geometry,un=nt.material,Ji=nt.group;if(un.side===vt&&Kt.layers.test(K.layers)){let Gt=un.side;un.side=sn,un.needsUpdate=!0,Hf(Kt,J,K,Wn,un,Ji),un.side=Gt,un.needsUpdate=!0,Je=!0}}Je===!0&&(C.updateMultisampleRenderTarget(Re),C.updateRenderTargetMipmap(Re)),_.setRenderTarget(Oe),_.setClearColor(V,T),_.toneMapping=qe}function Ya(P,W,J){let K=W.isScene===!0?W.overrideMaterial:null;for(let Y=0,Pe=P.length;Y<Pe;Y++){let Oe=P[Y],qe=Oe.object,Je=Oe.geometry,at=K===null?Oe.material:K,Qe=Oe.group;qe.layers.test(J.layers)&&Hf(qe,W,J,Je,at,Qe)}}function Hf(P,W,J,K,Y,Pe){P.onBeforeRender(_,W,J,K,Y,Pe),P.modelViewMatrix.multiplyMatrices(J.matrixWorldInverse,P.matrixWorld),P.normalMatrix.getNormalMatrix(P.modelViewMatrix),Y.onBeforeRender(_,W,J,K,P,Pe),Y.transparent===!0&&Y.side===vt&&Y.forceSinglePass===!1?(Y.side=sn,Y.needsUpdate=!0,_.renderBufferDirect(J,W,K,Y,P,Pe),Y.side=zi,Y.needsUpdate=!0,_.renderBufferDirect(J,W,K,Y,P,Pe),Y.side=vt):_.renderBufferDirect(J,W,K,Y,P,Pe),P.onAfterRender(_,W,J,K,Y,Pe)}function Za(P,W,J){W.isScene!==!0&&(W=Le);let K=Te.get(P),Y=p.state.lights,Pe=p.state.shadowsArray,Oe=Y.state.version,qe=Ie.getParameters(P,Y.state,Pe,W,J),Je=Ie.getProgramCacheKey(qe),at=K.programs;K.environment=P.isMeshStandardMaterial?W.environment:null,K.fog=W.fog,K.envMap=(P.isMeshStandardMaterial?X:w).get(P.envMap||K.environment),at===void 0&&(P.addEventListener("dispose",xe),at=new Map,K.programs=at);let Qe=at.get(Je);if(Qe!==void 0){if(K.currentProgram===Qe&&K.lightsStateVersion===Oe)return Gf(P,qe),Qe}else qe.uniforms=Ie.getUniforms(P),P.onBuild(J,qe,_),P.onBeforeCompile(qe,_),Qe=Ie.acquireProgram(qe,Je),at.set(Je,Qe),K.uniforms=qe.uniforms;let nt=K.uniforms;return(!P.isShaderMaterial&&!P.isRawShaderMaterial||P.clipping===!0)&&(nt.clippingPlanes=je.uniform),Gf(P,qe),K.needsLights=Fm(P),K.lightsStateVersion=Oe,K.needsLights&&(nt.ambientLightColor.value=Y.state.ambient,nt.lightProbe.value=Y.state.probe,nt.directionalLights.value=Y.state.directional,nt.directionalLightShadows.value=Y.state.directionalShadow,nt.spotLights.value=Y.state.spot,nt.spotLightShadows.value=Y.state.spotShadow,nt.rectAreaLights.value=Y.state.rectArea,nt.ltc_1.value=Y.state.rectAreaLTC1,nt.ltc_2.value=Y.state.rectAreaLTC2,nt.pointLights.value=Y.state.point,nt.pointLightShadows.value=Y.state.pointShadow,nt.hemisphereLights.value=Y.state.hemi,nt.directionalShadowMap.value=Y.state.directionalShadowMap,nt.directionalShadowMatrix.value=Y.state.directionalShadowMatrix,nt.spotShadowMap.value=Y.state.spotShadowMap,nt.spotLightMatrix.value=Y.state.spotLightMatrix,nt.spotLightMap.value=Y.state.spotLightMap,nt.pointShadowMap.value=Y.state.pointShadowMap,nt.pointShadowMatrix.value=Y.state.pointShadowMatrix),K.currentProgram=Qe,K.uniformsList=null,Qe}function Vf(P){if(P.uniformsList===null){let W=P.currentProgram.getUniforms();P.uniformsList=jr.seqWithValue(W.seq,P.uniforms)}return P.uniformsList}function Gf(P,W){let J=Te.get(P);J.outputColorSpace=W.outputColorSpace,J.batching=W.batching,J.instancing=W.instancing,J.instancingColor=W.instancingColor,J.skinning=W.skinning,J.morphTargets=W.morphTargets,J.morphNormals=W.morphNormals,J.morphColors=W.morphColors,J.morphTargetsCount=W.morphTargetsCount,J.numClippingPlanes=W.numClippingPlanes,J.numIntersection=W.numClipIntersection,J.vertexAlphas=W.vertexAlphas,J.vertexTangents=W.vertexTangents,J.toneMapping=W.toneMapping}function zm(P,W,J,K,Y){W.isScene!==!0&&(W=Le),C.resetTextureUnits();let Pe=W.fog,Oe=K.isMeshStandardMaterial?W.environment:null,qe=A===null?_.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:is,Je=(K.isMeshStandardMaterial?X:w).get(K.envMap||Oe),at=K.vertexColors===!0&&!!J.attributes.color&&J.attributes.color.itemSize===4,Qe=!!J.attributes.tangent&&(!!K.normalMap||K.anisotropy>0),nt=!!J.morphAttributes.position,Kt=!!J.morphAttributes.normal,Wn=!!J.morphAttributes.color,un=ws;K.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(un=_.toneMapping);let Ji=J.morphAttributes.position||J.morphAttributes.normal||J.morphAttributes.color,Gt=Ji!==void 0?Ji.length:0,ht=Te.get(K),ah=p.state.lights;if(ie===!0&&(Ee===!0||P!==S)){let oi=P===S&&K.id===F;je.setState(K,P,oi)}let Zt=!1;K.version===ht.__version?(ht.needsLights&&ht.lightsStateVersion!==ah.state.version||ht.outputColorSpace!==qe||Y.isBatchedMesh&&ht.batching===!1||!Y.isBatchedMesh&&ht.batching===!0||Y.isInstancedMesh&&ht.instancing===!1||!Y.isInstancedMesh&&ht.instancing===!0||Y.isSkinnedMesh&&ht.skinning===!1||!Y.isSkinnedMesh&&ht.skinning===!0||Y.isInstancedMesh&&ht.instancingColor===!0&&Y.instanceColor===null||Y.isInstancedMesh&&ht.instancingColor===!1&&Y.instanceColor!==null||ht.envMap!==Je||K.fog===!0&&ht.fog!==Pe||ht.numClippingPlanes!==void 0&&(ht.numClippingPlanes!==je.numPlanes||ht.numIntersection!==je.numIntersection)||ht.vertexAlphas!==at||ht.vertexTangents!==Qe||ht.morphTargets!==nt||ht.morphNormals!==Kt||ht.morphColors!==Wn||ht.toneMapping!==un||de.isWebGL2===!0&&ht.morphTargetsCount!==Gt)&&(Zt=!0):(Zt=!0,ht.__version=K.version);let Ys=ht.currentProgram;Zt===!0&&(Ys=Za(K,W,Y));let Wf=!1,ko=!1,lh=!1,bn=Ys.getUniforms(),Zs=ht.uniforms;if(ne.useProgram(Ys.program)&&(Wf=!0,ko=!0,lh=!0),K.id!==F&&(F=K.id,ko=!0),Wf||S!==P){bn.setValue(k,"projectionMatrix",P.projectionMatrix),bn.setValue(k,"viewMatrix",P.matrixWorldInverse);let oi=bn.map.cameraPosition;oi!==void 0&&oi.setValue(k,Ye.setFromMatrixPosition(P.matrixWorld)),de.logarithmicDepthBuffer&&bn.setValue(k,"logDepthBufFC",2/(Math.log(P.far+1)/Math.LN2)),(K.isMeshPhongMaterial||K.isMeshToonMaterial||K.isMeshLambertMaterial||K.isMeshBasicMaterial||K.isMeshStandardMaterial||K.isShaderMaterial)&&bn.setValue(k,"isOrthographic",P.isOrthographicCamera===!0),S!==P&&(S=P,ko=!0,lh=!0)}if(Y.isSkinnedMesh){bn.setOptional(k,Y,"bindMatrix"),bn.setOptional(k,Y,"bindMatrixInverse");let oi=Y.skeleton;oi&&(de.floatVertexTextures?(oi.boneTexture===null&&oi.computeBoneTexture(),bn.setValue(k,"boneTexture",oi.boneTexture,C)):console.warn("THREE.WebGLRenderer: SkinnedMesh can only be used with WebGL 2. With WebGL 1 OES_texture_float and vertex textures support is required."))}Y.isBatchedMesh&&(bn.setOptional(k,Y,"batchingTexture"),bn.setValue(k,"batchingTexture",Y._matricesTexture,C));let ch=J.morphAttributes;if((ch.position!==void 0||ch.normal!==void 0||ch.color!==void 0&&de.isWebGL2===!0)&&z.update(Y,J,Ys),(ko||ht.receiveShadow!==Y.receiveShadow)&&(ht.receiveShadow=Y.receiveShadow,bn.setValue(k,"receiveShadow",Y.receiveShadow)),K.isMeshGouraudMaterial&&K.envMap!==null&&(Zs.envMap.value=Je,Zs.flipEnvMap.value=Je.isCubeTexture&&Je.isRenderTargetTexture===!1?-1:1),ko&&(bn.setValue(k,"toneMappingExposure",_.toneMappingExposure),ht.needsLights&&Om(Zs,lh),Pe&&K.fog===!0&&we.refreshFogUniforms(Zs,Pe),we.refreshMaterialUniforms(Zs,K,q,H,Re),jr.upload(k,Vf(ht),Zs,C)),K.isShaderMaterial&&K.uniformsNeedUpdate===!0&&(jr.upload(k,Vf(ht),Zs,C),K.uniformsNeedUpdate=!1),K.isSpriteMaterial&&bn.setValue(k,"center",Y.center),bn.setValue(k,"modelViewMatrix",Y.modelViewMatrix),bn.setValue(k,"normalMatrix",Y.normalMatrix),bn.setValue(k,"modelMatrix",Y.matrixWorld),K.isShaderMaterial||K.isRawShaderMaterial){let oi=K.uniformsGroups;for(let hh=0,km=oi.length;hh<km;hh++)if(de.isWebGL2){let Xf=oi[hh];ct.update(Xf,Ys),ct.bind(Xf,Ys)}else console.warn("THREE.WebGLRenderer: Uniform Buffer Objects can only be used with WebGL 2.")}return Ys}function Om(P,W){P.ambientLightColor.needsUpdate=W,P.lightProbe.needsUpdate=W,P.directionalLights.needsUpdate=W,P.directionalLightShadows.needsUpdate=W,P.pointLights.needsUpdate=W,P.pointLightShadows.needsUpdate=W,P.spotLights.needsUpdate=W,P.spotLightShadows.needsUpdate=W,P.rectAreaLights.needsUpdate=W,P.hemisphereLights.needsUpdate=W}function Fm(P){return P.isMeshLambertMaterial||P.isMeshToonMaterial||P.isMeshPhongMaterial||P.isMeshStandardMaterial||P.isShadowMaterial||P.isShaderMaterial&&P.lights===!0}this.getActiveCubeFace=function(){return U},this.getActiveMipmapLevel=function(){return I},this.getRenderTarget=function(){return A},this.setRenderTargetTextures=function(P,W,J){Te.get(P.texture).__webglTexture=W,Te.get(P.depthTexture).__webglTexture=J;let K=Te.get(P);K.__hasExternalTextures=!0,K.__hasExternalTextures&&(K.__autoAllocateDepthBuffer=J===void 0,K.__autoAllocateDepthBuffer||te.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),K.__useRenderToTexture=!1))},this.setRenderTargetFramebuffer=function(P,W){let J=Te.get(P);J.__webglFramebuffer=W,J.__useDefaultFramebuffer=W===void 0},this.setRenderTarget=function(P,W=0,J=0){A=P,U=W,I=J;let K=!0,Y=null,Pe=!1,Oe=!1;if(P){let Je=Te.get(P);Je.__useDefaultFramebuffer!==void 0?(ne.bindFramebuffer(k.FRAMEBUFFER,null),K=!1):Je.__webglFramebuffer===void 0?C.setupRenderTarget(P):Je.__hasExternalTextures&&C.rebindTextures(P,Te.get(P.texture).__webglTexture,Te.get(P.depthTexture).__webglTexture);let at=P.texture;(at.isData3DTexture||at.isDataArrayTexture||at.isCompressedArrayTexture)&&(Oe=!0);let Qe=Te.get(P).__webglFramebuffer;P.isWebGLCubeRenderTarget?(Array.isArray(Qe[W])?Y=Qe[W][J]:Y=Qe[W],Pe=!0):de.isWebGL2&&P.samples>0&&C.useMultisampledRTT(P)===!1?Y=Te.get(P).__webglMultisampledFramebuffer:Array.isArray(Qe)?Y=Qe[J]:Y=Qe,b.copy(P.viewport),D.copy(P.scissor),L=P.scissorTest}else b.copy(re).multiplyScalar(q).floor(),D.copy(ae).multiplyScalar(q).floor(),L=pe;if(ne.bindFramebuffer(k.FRAMEBUFFER,Y)&&de.drawBuffers&&K&&ne.drawBuffers(P,Y),ne.viewport(b),ne.scissor(D),ne.setScissorTest(L),Pe){let Je=Te.get(P.texture);k.framebufferTexture2D(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0,k.TEXTURE_CUBE_MAP_POSITIVE_X+W,Je.__webglTexture,J)}else if(Oe){let Je=Te.get(P.texture),at=W||0;k.framebufferTextureLayer(k.FRAMEBUFFER,k.COLOR_ATTACHMENT0,Je.__webglTexture,J||0,at)}F=-1},this.readRenderTargetPixels=function(P,W,J,K,Y,Pe,Oe){if(!(P&&P.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let qe=Te.get(P).__webglFramebuffer;if(P.isWebGLCubeRenderTarget&&Oe!==void 0&&(qe=qe[Oe]),qe){ne.bindFramebuffer(k.FRAMEBUFFER,qe);try{let Je=P.texture,at=Je.format,Qe=Je.type;if(at!==Ei&&me.convert(at)!==k.getParameter(k.IMPLEMENTATION_COLOR_READ_FORMAT)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}let nt=Qe===Zn&&(te.has("EXT_color_buffer_half_float")||de.isWebGL2&&te.has("EXT_color_buffer_float"));if(Qe!==Ts&&me.convert(Qe)!==k.getParameter(k.IMPLEMENTATION_COLOR_READ_TYPE)&&!(Qe===Ms&&(de.isWebGL2||te.has("OES_texture_float")||te.has("WEBGL_color_buffer_float")))&&!nt){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}W>=0&&W<=P.width-K&&J>=0&&J<=P.height-Y&&k.readPixels(W,J,K,Y,me.convert(at),me.convert(Qe),Pe)}finally{let Je=A!==null?Te.get(A).__webglFramebuffer:null;ne.bindFramebuffer(k.FRAMEBUFFER,Je)}}},this.copyFramebufferToTexture=function(P,W,J=0){let K=Math.pow(2,-J),Y=Math.floor(W.image.width*K),Pe=Math.floor(W.image.height*K);C.setTexture2D(W,0),k.copyTexSubImage2D(k.TEXTURE_2D,J,0,0,P.x,P.y,Y,Pe),ne.unbindTexture()},this.copyTextureToTexture=function(P,W,J,K=0){let Y=W.image.width,Pe=W.image.height,Oe=me.convert(J.format),qe=me.convert(J.type);C.setTexture2D(J,0),k.pixelStorei(k.UNPACK_FLIP_Y_WEBGL,J.flipY),k.pixelStorei(k.UNPACK_PREMULTIPLY_ALPHA_WEBGL,J.premultiplyAlpha),k.pixelStorei(k.UNPACK_ALIGNMENT,J.unpackAlignment),W.isDataTexture?k.texSubImage2D(k.TEXTURE_2D,K,P.x,P.y,Y,Pe,Oe,qe,W.image.data):W.isCompressedTexture?k.compressedTexSubImage2D(k.TEXTURE_2D,K,P.x,P.y,W.mipmaps[0].width,W.mipmaps[0].height,Oe,W.mipmaps[0].data):k.texSubImage2D(k.TEXTURE_2D,K,P.x,P.y,Oe,qe,W.image),K===0&&J.generateMipmaps&&k.generateMipmap(k.TEXTURE_2D),ne.unbindTexture()},this.copyTextureToTexture3D=function(P,W,J,K,Y=0){if(_.isWebGL1Renderer){console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: can only be used with WebGL2.");return}let Pe=P.max.x-P.min.x+1,Oe=P.max.y-P.min.y+1,qe=P.max.z-P.min.z+1,Je=me.convert(K.format),at=me.convert(K.type),Qe;if(K.isData3DTexture)C.setTexture3D(K,0),Qe=k.TEXTURE_3D;else if(K.isDataArrayTexture||K.isCompressedArrayTexture)C.setTexture2DArray(K,0),Qe=k.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}k.pixelStorei(k.UNPACK_FLIP_Y_WEBGL,K.flipY),k.pixelStorei(k.UNPACK_PREMULTIPLY_ALPHA_WEBGL,K.premultiplyAlpha),k.pixelStorei(k.UNPACK_ALIGNMENT,K.unpackAlignment);let nt=k.getParameter(k.UNPACK_ROW_LENGTH),Kt=k.getParameter(k.UNPACK_IMAGE_HEIGHT),Wn=k.getParameter(k.UNPACK_SKIP_PIXELS),un=k.getParameter(k.UNPACK_SKIP_ROWS),Ji=k.getParameter(k.UNPACK_SKIP_IMAGES),Gt=J.isCompressedTexture?J.mipmaps[Y]:J.image;k.pixelStorei(k.UNPACK_ROW_LENGTH,Gt.width),k.pixelStorei(k.UNPACK_IMAGE_HEIGHT,Gt.height),k.pixelStorei(k.UNPACK_SKIP_PIXELS,P.min.x),k.pixelStorei(k.UNPACK_SKIP_ROWS,P.min.y),k.pixelStorei(k.UNPACK_SKIP_IMAGES,P.min.z),J.isDataTexture||J.isData3DTexture?k.texSubImage3D(Qe,Y,W.x,W.y,W.z,Pe,Oe,qe,Je,at,Gt.data):J.isCompressedArrayTexture?(console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: untested support for compressed srcTexture."),k.compressedTexSubImage3D(Qe,Y,W.x,W.y,W.z,Pe,Oe,qe,Je,Gt.data)):k.texSubImage3D(Qe,Y,W.x,W.y,W.z,Pe,Oe,qe,Je,at,Gt),k.pixelStorei(k.UNPACK_ROW_LENGTH,nt),k.pixelStorei(k.UNPACK_IMAGE_HEIGHT,Kt),k.pixelStorei(k.UNPACK_SKIP_PIXELS,Wn),k.pixelStorei(k.UNPACK_SKIP_ROWS,un),k.pixelStorei(k.UNPACK_SKIP_IMAGES,Ji),Y===0&&K.generateMipmaps&&k.generateMipmap(Qe),ne.unbindTexture()},this.initTexture=function(P){P.isCubeTexture?C.setTextureCube(P,0):P.isData3DTexture?C.setTexture3D(P,0):P.isDataArrayTexture||P.isCompressedArrayTexture?C.setTexture2DArray(P,0):C.setTexture2D(P,0),ne.unbindTexture()},this.resetState=function(){U=0,I=0,A=null,ne.reset(),Ne.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return ns}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===Wu?"display-p3":"srgb",t.unpackColorSpace=wt.workingColorSpace===rc?"display-p3":"srgb"}get outputEncoding(){return console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace===Jt?rr:zp}set outputEncoding(e){console.warn("THREE.WebGLRenderer: Property .outputEncoding has been removed. Use .outputColorSpace instead."),this.outputColorSpace=e===rr?Jt:is}get useLegacyLights(){return console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights}set useLegacyLights(e){console.warn("THREE.WebGLRenderer: The property .useLegacyLights has been deprecated. Migrate your lighting according to the following guide: https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733."),this._useLegacyLights=e}},mu=class extends ra{};mu.prototype.isWebGL1Renderer=!0;var ro=class extends pn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t}},gu=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=jh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=Ni()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return console.warn("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Ni()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Ni()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},Ln=new v,Gl=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)Ln.fromBufferAttribute(this,t),Ln.applyMatrix4(e),this.setXYZ(t,Ln.x,Ln.y,Ln.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Ln.fromBufferAttribute(this,t),Ln.applyNormalMatrix(e),this.setXYZ(t,Ln.x,Ln.y,Ln.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Ln.fromBufferAttribute(this,t),Ln.transformDirection(e),this.setXYZ(t,Ln.x,Ln.y,Ln.z);return this}setX(e,t){return this.normalized&&(t=Ct(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=Ct(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=Ct(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=Ct(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=Di(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=Di(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=Di(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=Di(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=Ct(t,this.array),i=Ct(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=Ct(t,this.array),i=Ct(i,this.array),s=Ct(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=Ct(t,this.array),i=Ct(i,this.array),s=Ct(s,this.array),r=Ct(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new wn(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},ar=class extends Bi{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new ge(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Wr,Wo=new v,Xr=new v,qr=new v,Yr=new j,Xo=new j,Zp=new bt,yl=new v,qo=new v,_l=new v,fp=new j,Bh=new j,dp=new j,lr=class extends pn{constructor(e=new ar){if(super(),this.isSprite=!0,this.type="Sprite",Wr===void 0){Wr=new Ft;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new gu(t,5);Wr.setIndex([0,1,2,0,2,3]),Wr.setAttribute("position",new Gl(i,3,0,!1)),Wr.setAttribute("uv",new Gl(i,2,3,!1))}this.geometry=Wr,this.material=e,this.center=new j(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Xr.setFromMatrixScale(this.matrixWorld),Zp.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),qr.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Xr.multiplyScalar(-qr.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;vl(yl.set(-.5,-.5,0),qr,o,Xr,s,r),vl(qo.set(.5,-.5,0),qr,o,Xr,s,r),vl(_l.set(.5,.5,0),qr,o,Xr,s,r),fp.set(0,0),Bh.set(1,0),dp.set(1,1);let a=e.ray.intersectTriangle(yl,qo,_l,!1,Wo);if(a===null&&(vl(qo.set(-.5,.5,0),qr,o,Xr,s,r),Bh.set(0,1),a=e.ray.intersectTriangle(yl,_l,qo,!1,Wo),a===null))return;let l=e.ray.origin.distanceTo(Wo);l<e.near||l>e.far||t.push({distance:l,point:Wo.clone(),uv:nr.getInterpolation(Wo,yl,qo,_l,fp,Bh,dp,new j),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function vl(n,e,t,i,s,r){Yr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(Xo.x=r*Yr.x-s*Yr.y,Xo.y=s*Yr.x+r*Yr.y):Xo.copy(Yr),n.copy(e),n.x+=Xo.x,n.y+=Xo.y,n.applyMatrix4(Zp)}var oo=class extends Bi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new ge(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},pp=new v,mp=new v,gp=new bt,Hh=new or,xl=new Rs,Wl=class extends pn{constructor(e=new Ft,t=new oo){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)pp.fromBufferAttribute(t,s-1),mp.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=pp.distanceTo(mp);e.setAttribute("lineDistance",new et(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),xl.copy(i.boundingSphere),xl.applyMatrix4(s),xl.radius+=r,e.ray.intersectsSphere(xl)===!1)return;gp.copy(s).invert(),Hh.copy(e.ray).applyMatrix4(gp);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=new v,h=new v,u=new v,f=new v,d=this.isLineSegments?2:1,g=i.index,p=i.attributes.position;if(g!==null){let m=Math.max(0,o.start),x=Math.min(g.count,o.start+o.count);for(let _=m,M=x-1;_<M;_+=d){let U=g.getX(_),I=g.getX(_+1);if(c.fromBufferAttribute(p,U),h.fromBufferAttribute(p,I),Hh.distanceSqToSegment(c,h,f,u)>l)continue;f.applyMatrix4(this.matrixWorld);let F=e.ray.origin.distanceTo(f);F<e.near||F>e.far||t.push({distance:F,point:u.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}else{let m=Math.max(0,o.start),x=Math.min(p.count,o.start+o.count);for(let _=m,M=x-1;_<M;_+=d){if(c.fromBufferAttribute(p,_),h.fromBufferAttribute(p,_+1),Hh.distanceSqToSegment(c,h,f,u)>l)continue;f.applyMatrix4(this.matrixWorld);let I=e.ray.origin.distanceTo(f);I<e.near||I>e.far||t.push({distance:I,point:u.clone().applyMatrix4(this.matrixWorld),index:_,face:null,faceIndex:null,object:this})}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};var cr=class extends ci{constructor(e,t,i,s,r,o,a,l,c){super(e,t,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},ui=class{constructor(){this.type="Curve",this.arcLengthDivisions=200}getPoint(){return console.warn("THREE.Curve: .getPoint() not implemented."),null}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,s=this.getPoint(0),r=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),r+=i.distanceTo(s),t.push(r),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t){let i=this.getLengths(),s=0,r=i.length,o;t?o=t:o=e*i[r-1];let a=0,l=r-1,c;for(;a<=l;)if(s=Math.floor(a+(l-a)/2),c=i[s]-o,c<0)a=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,i[s]===o)return s/(r-1);let h=i[s],f=i[s+1]-h,d=(o-h)/f;return(s+d)/(r-1)}getTangent(e,t){let s=e-1e-4,r=e+1e-4;s<0&&(s=0),r>1&&(r=1);let o=this.getPoint(s),a=this.getPoint(r),l=t||(o.isVector2?new j:new v);return l.copy(a).sub(o).normalize(),l}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t){let i=new v,s=[],r=[],o=[],a=new v,l=new bt;for(let d=0;d<=e;d++){let g=d/e;s[d]=this.getTangentAt(g,new v)}r[0]=new v,o[0]=new v;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),u=Math.abs(s[0].y),f=Math.abs(s[0].z);h<=c&&(c=h,i.set(1,0,0)),u<=c&&(c=u,i.set(0,1,0)),f<=c&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),r[0].crossVectors(s[0],a),o[0].crossVectors(s[0],r[0]);for(let d=1;d<=e;d++){if(r[d]=r[d-1].clone(),o[d]=o[d-1].clone(),a.crossVectors(s[d-1],s[d]),a.length()>Number.EPSILON){a.normalize();let g=Math.acos(en(s[d-1].dot(s[d]),-1,1));r[d].applyMatrix4(l.makeRotationAxis(a,g))}o[d].crossVectors(s[d],r[d])}if(t===!0){let d=Math.acos(en(r[0].dot(r[e]),-1,1));d/=e,s[0].dot(a.crossVectors(r[0],r[e]))>0&&(d=-d);for(let g=1;g<=e;g++)r[g].applyMatrix4(l.makeRotationAxis(s[g],d*g)),o[g].crossVectors(s[g],r[g])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){let e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}},oa=class extends ui{constructor(e=0,t=0,i=1,s=1,r=0,o=Math.PI*2,a=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=a,this.aRotation=l}getPoint(e,t){let i=t||new j,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(o?r=0:r=s),this.aClockwise===!0&&!o&&(r===s?r=-s:r=r-s);let a=this.aStartAngle+e*r,l=this.aX+this.xRadius*Math.cos(a),c=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){let h=Math.cos(this.aRotation),u=Math.sin(this.aRotation),f=l-this.aX,d=c-this.aY;l=f*h-d*u+this.aX,c=f*u+d*h+this.aY}return i.set(l,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},yu=class extends oa{constructor(e,t,i,s,r,o){super(e,t,i,i,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}};function Yu(){let n=0,e=0,t=0,i=0;function s(r,o,a,l){n=r,e=a,t=-3*r+3*o-2*a-l,i=2*r-2*o+a+l}return{initCatmullRom:function(r,o,a,l,c){s(o,a,c*(a-r),c*(l-o))},initNonuniformCatmullRom:function(r,o,a,l,c,h,u){let f=(o-r)/c-(a-r)/(c+h)+(a-o)/h,d=(a-o)/h-(l-o)/(h+u)+(l-a)/u;f*=h,d*=h,s(o,a,f,d)},calc:function(r){let o=r*r,a=o*r;return n+e*r+t*o+i*a}}}var bl=new v,Vh=new Yu,Gh=new Yu,Wh=new Yu,Cs=class extends ui{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new v){let i=t,s=this.points,r=s.length,o=(r-(this.closed?0:1))*e,a=Math.floor(o),l=o-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/r)+1)*r:l===0&&a===r-1&&(a=r-2,l=1);let c,h;this.closed||a>0?c=s[(a-1)%r]:(bl.subVectors(s[0],s[1]).add(s[0]),c=bl);let u=s[a%r],f=s[(a+1)%r];if(this.closed||a+2<r?h=s[(a+2)%r]:(bl.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=bl),this.curveType==="centripetal"||this.curveType==="chordal"){let d=this.curveType==="chordal"?.5:.25,g=Math.pow(c.distanceToSquared(u),d),y=Math.pow(u.distanceToSquared(f),d),p=Math.pow(f.distanceToSquared(h),d);y<1e-4&&(y=1),g<1e-4&&(g=y),p<1e-4&&(p=y),Vh.initNonuniformCatmullRom(c.x,u.x,f.x,h.x,g,y,p),Gh.initNonuniformCatmullRom(c.y,u.y,f.y,h.y,g,y,p),Wh.initNonuniformCatmullRom(c.z,u.z,f.z,h.z,g,y,p)}else this.curveType==="catmullrom"&&(Vh.initCatmullRom(c.x,u.x,f.x,h.x,this.tension),Gh.initCatmullRom(c.y,u.y,f.y,h.y,this.tension),Wh.initCatmullRom(c.z,u.z,f.z,h.z,this.tension));return i.set(Vh.calc(l),Gh.calc(l),Wh.calc(l)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new v().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function yp(n,e,t,i,s){let r=(i-e)*.5,o=(s-t)*.5,a=n*n,l=n*a;return(2*t-2*i+r+o)*l+(-3*t+3*i-2*r-o)*a+r*n+t}function Fx(n,e){let t=1-n;return t*t*e}function kx(n,e){return 2*(1-n)*n*e}function Bx(n,e){return n*n*e}function jo(n,e,t,i){return Fx(n,e)+kx(n,t)+Bx(n,i)}function Hx(n,e){let t=1-n;return t*t*t*e}function Vx(n,e){let t=1-n;return 3*t*t*n*e}function Gx(n,e){return 3*(1-n)*n*n*e}function Wx(n,e){return n*n*n*e}function Qo(n,e,t,i,s){return Hx(n,e)+Vx(n,t)+Gx(n,i)+Wx(n,s)}var Xl=class extends ui{constructor(e=new j,t=new j,i=new j,s=new j){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Qo(e,s.x,r.x,o.x,a.x),Qo(e,s.y,r.y,o.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},_u=class extends ui{constructor(e=new v,t=new v,i=new v,s=new v){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new v){let i=t,s=this.v0,r=this.v1,o=this.v2,a=this.v3;return i.set(Qo(e,s.x,r.x,o.x,a.x),Qo(e,s.y,r.y,o.y,a.y),Qo(e,s.z,r.z,o.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},ql=class extends ui{constructor(e=new j,t=new j){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new j){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new j){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},vu=class extends ui{constructor(e=new v,t=new v){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new v){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new v){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Yl=class extends ui{constructor(e=new j,t=new j,i=new j){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new j){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(jo(e,s.x,r.x,o.x),jo(e,s.y,r.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Zl=class extends ui{constructor(e=new v,t=new v,i=new v){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new v){let i=t,s=this.v0,r=this.v1,o=this.v2;return i.set(jo(e,s.x,r.x,o.x),jo(e,s.y,r.y,o.y),jo(e,s.z,r.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Jl=class extends ui{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new j){let i=t,s=this.points,r=(s.length-1)*e,o=Math.floor(r),a=r-o,l=s[o===0?o:o-1],c=s[o],h=s[o>s.length-2?s.length-1:o+1],u=s[o>s.length-3?s.length-1:o+2];return i.set(yp(a,l.x,c.x,h.x,u.x),yp(a,l.y,c.y,h.y,u.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let s=e.points[t];this.points.push(new j().fromArray(s))}return this}},Kl=Object.freeze({__proto__:null,ArcCurve:yu,CatmullRomCurve3:Cs,CubicBezierCurve:Xl,CubicBezierCurve3:_u,EllipseCurve:oa,LineCurve:ql,LineCurve3:vu,QuadraticBezierCurve:Yl,QuadraticBezierCurve3:Zl,SplineCurve:Jl}),xu=class extends ui{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new Kl[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=i){let o=s[r]-i,a=this.curves[r],l=a.getLength(),c=l===0?0:1-o/l;return a.getPointAt(c,t)}r++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],a=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,l=o.getPoints(a);for(let c=0;c<l.length;c++){let h=l[c];i&&i.equals(h)||(t.push(h),i=h)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let s=e.curves[t];this.curves.push(new Kl[s.type]().fromJSON(s))}return this}},Ps=class extends xu{constructor(e){super(),this.type="Path",this.currentPoint=new j,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new ql(this.currentPoint.clone(),new j(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){let r=new Yl(this.currentPoint.clone(),new j(e,t),new j(i,s));return this.curves.push(r),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,r,o){let a=new Xl(this.currentPoint.clone(),new j(e,t),new j(i,s),new j(r,o));return this.curves.push(a),this.currentPoint.set(r,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new Jl(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,r,o){let a=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(e+a,t+l,i,s,r,o),this}absarc(e,t,i,s,r,o){return this.absellipse(e,t,i,i,s,r,o),this}ellipse(e,t,i,s,r,o,a,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(e+c,t+h,i,s,r,o,a,l),this}absellipse(e,t,i,s,r,o,a,l){let c=new oa(e,t,i,s,r,o,a,l);if(this.curves.length>0){let u=c.getPoint(0);u.equals(this.currentPoint)||this.lineTo(u.x,u.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},aa=class n extends Ft{constructor(e=[new j(0,-.5),new j(.5,0),new j(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=en(s,0,Math.PI*2);let r=[],o=[],a=[],l=[],c=[],h=1/t,u=new v,f=new j,d=new v,g=new v,y=new v,p=0,m=0;for(let x=0;x<=e.length-1;x++)switch(x){case 0:p=e[x+1].x-e[x].x,m=e[x+1].y-e[x].y,d.x=m*1,d.y=-p,d.z=m*0,y.copy(d),d.normalize(),l.push(d.x,d.y,d.z);break;case e.length-1:l.push(y.x,y.y,y.z);break;default:p=e[x+1].x-e[x].x,m=e[x+1].y-e[x].y,d.x=m*1,d.y=-p,d.z=m*0,g.copy(d),d.x+=y.x,d.y+=y.y,d.z+=y.z,d.normalize(),l.push(d.x,d.y,d.z),y.copy(g)}for(let x=0;x<=t;x++){let _=i+x*h*s,M=Math.sin(_),U=Math.cos(_);for(let I=0;I<=e.length-1;I++){u.x=e[I].x*M,u.y=e[I].y,u.z=e[I].x*U,o.push(u.x,u.y,u.z),f.x=x/t,f.y=I/(e.length-1),a.push(f.x,f.y);let A=l[3*I+0]*M,F=l[3*I+1],S=l[3*I+0]*U;c.push(A,F,S)}}for(let x=0;x<t;x++)for(let _=0;_<e.length-1;_++){let M=_+x*e.length,U=M,I=M+e.length,A=M+e.length+1,F=M+1;r.push(U,I,F),r.push(A,F,I)}this.setIndex(r),this.setAttribute("position",new et(o,3)),this.setAttribute("uv",new et(a,2)),this.setAttribute("normal",new et(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},ss=class n extends aa{constructor(e=1,t=1,i=4,s=8){let r=new Ps;r.absarc(0,-t/2,e,Math.PI*1.5,0),r.absarc(0,t/2,e,0,Math.PI*.5),super(r.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new n(e.radius,e.length,e.capSegments,e.radialSegments)}},Hi=class n extends Ft{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],l=[],c=new v,h=new j;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let u=0,f=3;u<=t;u++,f+=3){let d=i+u/t*s;c.x=e*Math.cos(d),c.y=e*Math.sin(d),o.push(c.x,c.y,c.z),a.push(0,0,1),h.x=(o[f]/e+1)/2,h.y=(o[f+1]/e+1)/2,l.push(h.x,h.y)}for(let u=1;u<=t;u++)r.push(u,u+1,0);this.setIndex(r),this.setAttribute("position",new et(o,3)),this.setAttribute("normal",new et(a,3)),this.setAttribute("uv",new et(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},ke=class n extends Ft{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],u=[],f=[],d=[],g=0,y=[],p=i/2,m=0;x(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(h),this.setAttribute("position",new et(u,3)),this.setAttribute("normal",new et(f,3)),this.setAttribute("uv",new et(d,2));function x(){let M=new v,U=new v,I=0,A=(t-e)/i;for(let F=0;F<=r;F++){let S=[],b=F/r,D=b*(t-e)+e;for(let L=0;L<=s;L++){let V=L/s,T=V*l+a,N=Math.sin(T),H=Math.cos(T);U.x=D*N,U.y=-b*i+p,U.z=D*H,u.push(U.x,U.y,U.z),M.set(N,A,H).normalize(),f.push(M.x,M.y,M.z),d.push(V,1-b),S.push(g++)}y.push(S)}for(let F=0;F<s;F++)for(let S=0;S<r;S++){let b=y[S][F],D=y[S+1][F],L=y[S+1][F+1],V=y[S][F+1];h.push(b,D,V),h.push(D,L,V),I+=6}c.addGroup(m,I,0),m+=I}function _(M){let U=g,I=new j,A=new v,F=0,S=M===!0?e:t,b=M===!0?1:-1;for(let L=1;L<=s;L++)u.push(0,p*b,0),f.push(0,b,0),d.push(.5,.5),g++;let D=g;for(let L=0;L<=s;L++){let T=L/s*l+a,N=Math.cos(T),H=Math.sin(T);A.x=S*H,A.y=p*b,A.z=S*N,u.push(A.x,A.y,A.z),f.push(0,b,0),I.x=N*.5+.5,I.y=H*.5*b+.5,d.push(I.x,I.y),g++}for(let L=0;L<s;L++){let V=U+L,T=D+L;M===!0?h.push(T,T+1,V):h.push(T+1,T,V),F+=3}c.addGroup(m,F,M===!0?1:2),m+=F}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},rs=class n extends ke{constructor(e=1,t=1,i=32,s=1,r=!1,o=0,a=Math.PI*2){super(0,e,t,i,s,r,o,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:a}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},bu=class n extends Ft{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),h(),this.setAttribute("position",new et(r,3)),this.setAttribute("normal",new et(r.slice(),3)),this.setAttribute("uv",new et(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(x){let _=new v,M=new v,U=new v;for(let I=0;I<t.length;I+=3)d(t[I+0],_),d(t[I+1],M),d(t[I+2],U),l(_,M,U,x)}function l(x,_,M,U){let I=U+1,A=[];for(let F=0;F<=I;F++){A[F]=[];let S=x.clone().lerp(M,F/I),b=_.clone().lerp(M,F/I),D=I-F;for(let L=0;L<=D;L++)L===0&&F===I?A[F][L]=S:A[F][L]=S.clone().lerp(b,L/D)}for(let F=0;F<I;F++)for(let S=0;S<2*(I-F)-1;S++){let b=Math.floor(S/2);S%2===0?(f(A[F][b+1]),f(A[F+1][b]),f(A[F][b])):(f(A[F][b+1]),f(A[F+1][b+1]),f(A[F+1][b]))}}function c(x){let _=new v;for(let M=0;M<r.length;M+=3)_.x=r[M+0],_.y=r[M+1],_.z=r[M+2],_.normalize().multiplyScalar(x),r[M+0]=_.x,r[M+1]=_.y,r[M+2]=_.z}function h(){let x=new v;for(let _=0;_<r.length;_+=3){x.x=r[_+0],x.y=r[_+1],x.z=r[_+2];let M=p(x)/2/Math.PI+.5,U=m(x)/Math.PI+.5;o.push(M,1-U)}g(),u()}function u(){for(let x=0;x<o.length;x+=6){let _=o[x+0],M=o[x+2],U=o[x+4],I=Math.max(_,M,U),A=Math.min(_,M,U);I>.9&&A<.1&&(_<.2&&(o[x+0]+=1),M<.2&&(o[x+2]+=1),U<.2&&(o[x+4]+=1))}}function f(x){r.push(x.x,x.y,x.z)}function d(x,_){let M=x*3;_.x=e[M+0],_.y=e[M+1],_.z=e[M+2]}function g(){let x=new v,_=new v,M=new v,U=new v,I=new j,A=new j,F=new j;for(let S=0,b=0;S<r.length;S+=9,b+=6){x.set(r[S+0],r[S+1],r[S+2]),_.set(r[S+3],r[S+4],r[S+5]),M.set(r[S+6],r[S+7],r[S+8]),I.set(o[b+0],o[b+1]),A.set(o[b+2],o[b+3]),F.set(o[b+4],o[b+5]),U.copy(x).add(_).add(M).divideScalar(3);let D=p(U);y(I,b+0,x,D),y(A,b+2,_,D),y(F,b+4,M,D)}}function y(x,_,M,U){U<0&&x.x===1&&(o[_]=x.x-1),M.x===0&&M.z===0&&(o[_]=U/2/Math.PI+.5)}function p(x){return Math.atan2(x.z,-x.x)}function m(x){return Math.atan2(-x.y,Math.sqrt(x.x*x.x+x.z*x.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var Nn=class extends Ps{constructor(e){super(e),this.uuid=Ni(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let s=e.holes[t];this.holes.push(new Ps().fromJSON(s))}return this}},Xx={triangulate:function(n,e,t=2){let i=e&&e.length,s=i?e[0]*t:n.length,r=Jp(n,0,s,t,!0),o=[];if(!r||r.next===r.prev)return o;let a,l,c,h,u,f,d;if(i&&(r=Kx(n,e,r,t)),n.length>80*t){a=c=n[0],l=h=n[1];for(let g=t;g<s;g+=t)u=n[g],f=n[g+1],u<a&&(a=u),f<l&&(l=f),u>c&&(c=u),f>h&&(h=f);d=Math.max(c-a,h-l),d=d!==0?32767/d:0}return la(r,o,t,a,l,d,0),o}};function Jp(n,e,t,i,s){let r,o;if(s===ab(n,e,t,i)>0)for(r=e;r<t;r+=i)o=_p(r,n[r],n[r+1],o);else for(r=t-i;r>=e;r-=i)o=_p(r,n[r],n[r+1],o);return o&&lc(o,o.next)&&(ha(o),o=o.next),o}function hr(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(lc(t,t.next)||Wt(t.prev,t,t.next)===0)){if(ha(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function la(n,e,t,i,s,r,o){if(!n)return;!o&&r&&tb(n,i,s,r);let a=n,l,c;for(;n.prev!==n.next;){if(l=n.prev,c=n.next,r?Yx(n,i,s,r):qx(n)){e.push(l.i/t|0),e.push(n.i/t|0),e.push(c.i/t|0),ha(n),n=c.next,a=c.next;continue}if(n=c,n===a){o?o===1?(n=Zx(hr(n),e,t),la(n,e,t,i,s,r,2)):o===2&&Jx(n,e,t,i,s,r):la(hr(n),e,t,i,s,r,1);break}}}function qx(n){let e=n.prev,t=n,i=n.next;if(Wt(e,t,i)>=0)return!1;let s=e.x,r=t.x,o=i.x,a=e.y,l=t.y,c=i.y,h=s<r?s<o?s:o:r<o?r:o,u=a<l?a<c?a:c:l<c?l:c,f=s>r?s>o?s:o:r>o?r:o,d=a>l?a>c?a:c:l>c?l:c,g=i.next;for(;g!==e;){if(g.x>=h&&g.x<=f&&g.y>=u&&g.y<=d&&Kr(s,a,r,l,o,c,g.x,g.y)&&Wt(g.prev,g,g.next)>=0)return!1;g=g.next}return!0}function Yx(n,e,t,i){let s=n.prev,r=n,o=n.next;if(Wt(s,r,o)>=0)return!1;let a=s.x,l=r.x,c=o.x,h=s.y,u=r.y,f=o.y,d=a<l?a<c?a:c:l<c?l:c,g=h<u?h<f?h:f:u<f?u:f,y=a>l?a>c?a:c:l>c?l:c,p=h>u?h>f?h:f:u>f?u:f,m=Mu(d,g,e,t,i),x=Mu(y,p,e,t,i),_=n.prevZ,M=n.nextZ;for(;_&&_.z>=m&&M&&M.z<=x;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=p&&_!==s&&_!==o&&Kr(a,h,l,u,c,f,_.x,_.y)&&Wt(_.prev,_,_.next)>=0||(_=_.prevZ,M.x>=d&&M.x<=y&&M.y>=g&&M.y<=p&&M!==s&&M!==o&&Kr(a,h,l,u,c,f,M.x,M.y)&&Wt(M.prev,M,M.next)>=0))return!1;M=M.nextZ}for(;_&&_.z>=m;){if(_.x>=d&&_.x<=y&&_.y>=g&&_.y<=p&&_!==s&&_!==o&&Kr(a,h,l,u,c,f,_.x,_.y)&&Wt(_.prev,_,_.next)>=0)return!1;_=_.prevZ}for(;M&&M.z<=x;){if(M.x>=d&&M.x<=y&&M.y>=g&&M.y<=p&&M!==s&&M!==o&&Kr(a,h,l,u,c,f,M.x,M.y)&&Wt(M.prev,M,M.next)>=0)return!1;M=M.nextZ}return!0}function Zx(n,e,t){let i=n;do{let s=i.prev,r=i.next.next;!lc(s,r)&&Kp(s,i,i.next,r)&&ca(s,r)&&ca(r,s)&&(e.push(s.i/t|0),e.push(i.i/t|0),e.push(r.i/t|0),ha(i),ha(i.next),i=n=r),i=i.next}while(i!==n);return hr(i)}function Jx(n,e,t,i,s,r){let o=n;do{let a=o.next.next;for(;a!==o.prev;){if(o.i!==a.i&&sb(o,a)){let l=$p(o,a);o=hr(o,o.next),l=hr(l,l.next),la(o,e,t,i,s,r,0),la(l,e,t,i,s,r,0);return}a=a.next}o=o.next}while(o!==n)}function Kx(n,e,t,i){let s=[],r,o,a,l,c;for(r=0,o=e.length;r<o;r++)a=e[r]*i,l=r<o-1?e[r+1]*i:n.length,c=Jp(n,a,l,i,!1),c===c.next&&(c.steiner=!0),s.push(ib(c));for(s.sort($x),r=0;r<s.length;r++)t=jx(s[r],t);return t}function $x(n,e){return n.x-e.x}function jx(n,e){let t=Qx(n,e);if(!t)return e;let i=$p(t,n);return hr(i,i.next),hr(t,t.next)}function Qx(n,e){let t=e,i=-1/0,s,r=n.x,o=n.y;do{if(o<=t.y&&o>=t.next.y&&t.next.y!==t.y){let f=t.x+(o-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(f<=r&&f>i&&(i=f,s=t.x<t.next.x?t:t.next,f===r))return s}t=t.next}while(t!==e);if(!s)return null;let a=s,l=s.x,c=s.y,h=1/0,u;t=s;do r>=t.x&&t.x>=l&&r!==t.x&&Kr(o<c?r:i,o,l,c,o<c?i:r,o,t.x,t.y)&&(u=Math.abs(o-t.y)/(r-t.x),ca(t,n)&&(u<h||u===h&&(t.x>s.x||t.x===s.x&&eb(s,t)))&&(s=t,h=u)),t=t.next;while(t!==a);return s}function eb(n,e){return Wt(n.prev,n,e.prev)<0&&Wt(e.next,n,n.next)<0}function tb(n,e,t,i){let s=n;do s.z===0&&(s.z=Mu(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,nb(s)}function nb(n){let e,t,i,s,r,o,a,l,c=1;do{for(t=n,n=null,r=null,o=0;t;){for(o++,i=t,a=0,e=0;e<c&&(a++,i=i.nextZ,!!i);e++);for(l=c;a>0||l>0&&i;)a!==0&&(l===0||!i||t.z<=i.z)?(s=t,t=t.nextZ,a--):(s=i,i=i.nextZ,l--),r?r.nextZ=s:n=s,s.prevZ=r,r=s;t=i}r.nextZ=null,c*=2}while(o>1);return n}function Mu(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function ib(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function Kr(n,e,t,i,s,r,o,a){return(s-o)*(e-a)>=(n-o)*(r-a)&&(n-o)*(i-a)>=(t-o)*(e-a)&&(t-o)*(r-a)>=(s-o)*(i-a)}function sb(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!rb(n,e)&&(ca(n,e)&&ca(e,n)&&ob(n,e)&&(Wt(n.prev,n,e.prev)||Wt(n,e.prev,e))||lc(n,e)&&Wt(n.prev,n,n.next)>0&&Wt(e.prev,e,e.next)>0)}function Wt(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function lc(n,e){return n.x===e.x&&n.y===e.y}function Kp(n,e,t,i){let s=El(Wt(n,e,t)),r=El(Wt(n,e,i)),o=El(Wt(t,i,n)),a=El(Wt(t,i,e));return!!(s!==r&&o!==a||s===0&&Ml(n,t,e)||r===0&&Ml(n,i,e)||o===0&&Ml(t,n,i)||a===0&&Ml(t,e,i))}function Ml(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function El(n){return n>0?1:n<0?-1:0}function rb(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&Kp(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function ca(n,e){return Wt(n.prev,n,n.next)<0?Wt(n,e,n.next)>=0&&Wt(n,n.prev,e)>=0:Wt(n,e,n.prev)<0||Wt(n,n.next,e)<0}function ob(n,e){let t=n,i=!1,s=(n.x+e.x)/2,r=(n.y+e.y)/2;do t.y>r!=t.next.y>r&&t.next.y!==t.y&&s<(t.next.x-t.x)*(r-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function $p(n,e){let t=new Eu(n.i,n.x,n.y),i=new Eu(e.i,e.x,e.y),s=n.next,r=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,r.next=i,i.prev=r,i}function _p(n,e,t,i){let s=new Eu(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function ha(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function Eu(n,e,t){this.i=n,this.x=e,this.y=t,this.prev=null,this.next=null,this.z=0,this.prevZ=null,this.nextZ=null,this.steiner=!1}function ab(n,e,t,i){let s=0;for(let r=e,o=t-i;r<t;r+=i)s+=(n[o]-n[r])*(n[r+1]+n[o+1]),o=r;return s}var As=class n{static area(e){let t=e.length,i=0;for(let s=t-1,r=0;r<t;s=r++)i+=e[s].x*e[r].y-e[r].x*e[s].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],s=[],r=[];vp(e),xp(i,e);let o=e.length;t.forEach(vp);for(let l=0;l<t.length;l++)s.push(o),o+=t[l].length,xp(i,t[l]);let a=Xx.triangulate(i,s);for(let l=0;l<a.length;l+=3)r.push(a.slice(l,l+3));return r}};function vp(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function xp(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var Vi=class n extends Ft{constructor(e=new Nn([new j(.5,.5),new j(-.5,.5),new j(-.5,-.5),new j(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,s=[],r=[];for(let a=0,l=e.length;a<l;a++){let c=e[a];o(c)}this.setAttribute("position",new et(s,3)),this.setAttribute("uv",new et(r,2)),this.computeVertexNormals();function o(a){let l=[],c=t.curveSegments!==void 0?t.curveSegments:12,h=t.steps!==void 0?t.steps:1,u=t.depth!==void 0?t.depth:1,f=t.bevelEnabled!==void 0?t.bevelEnabled:!0,d=t.bevelThickness!==void 0?t.bevelThickness:.2,g=t.bevelSize!==void 0?t.bevelSize:d-.1,y=t.bevelOffset!==void 0?t.bevelOffset:0,p=t.bevelSegments!==void 0?t.bevelSegments:3,m=t.extrudePath,x=t.UVGenerator!==void 0?t.UVGenerator:lb,_,M=!1,U,I,A,F;m&&(_=m.getSpacedPoints(h),M=!0,f=!1,U=m.computeFrenetFrames(h,!1),I=new v,A=new v,F=new v),f||(p=0,d=0,g=0,y=0);let S=a.extractPoints(c),b=S.shape,D=S.holes;if(!As.isClockWise(b)){b=b.reverse();for(let k=0,_e=D.length;k<_e;k++){let te=D[k];As.isClockWise(te)&&(D[k]=te.reverse())}}let V=As.triangulateShape(b,D),T=b;for(let k=0,_e=D.length;k<_e;k++){let te=D[k];b=b.concat(te)}function N(k,_e,te){return _e||console.error("THREE.ExtrudeGeometry: vec does not exist"),k.clone().addScaledVector(_e,te)}let H=b.length,q=V.length;function Q(k,_e,te){let de,ne,Ue,Te=k.x-_e.x,C=k.y-_e.y,w=te.x-k.x,X=te.y-k.y,ue=Te*Te+C*C,le=Te*X-C*w;if(Math.abs(le)>Number.EPSILON){let oe=Math.sqrt(ue),Ie=Math.sqrt(w*w+X*X),we=_e.x-C/oe,Ce=_e.y+Te/oe,Fe=te.x-X/Ie,je=te.y+w/Ie,ce=((Fe-we)*X-(je-Ce)*w)/(Te*X-C*w);de=we+Te*ce-k.x,ne=Ce+C*ce-k.y;let lt=de*de+ne*ne;if(lt<=2)return new j(de,ne);Ue=Math.sqrt(lt/2)}else{let oe=!1;Te>Number.EPSILON?w>Number.EPSILON&&(oe=!0):Te<-Number.EPSILON?w<-Number.EPSILON&&(oe=!0):Math.sign(C)===Math.sign(X)&&(oe=!0),oe?(de=-C,ne=Te,Ue=Math.sqrt(ue)):(de=Te,ne=C,Ue=Math.sqrt(ue/2))}return new j(de/Ue,ne/Ue)}let $=[];for(let k=0,_e=T.length,te=_e-1,de=k+1;k<_e;k++,te++,de++)te===_e&&(te=0),de===_e&&(de=0),$[k]=Q(T[k],T[te],T[de]);let re=[],ae,pe=$.concat();for(let k=0,_e=D.length;k<_e;k++){let te=D[k];ae=[];for(let de=0,ne=te.length,Ue=ne-1,Te=de+1;de<ne;de++,Ue++,Te++)Ue===ne&&(Ue=0),Te===ne&&(Te=0),ae[de]=Q(te[de],te[Ue],te[Te]);re.push(ae),pe=pe.concat(ae)}for(let k=0;k<p;k++){let _e=k/p,te=d*Math.cos(_e*Math.PI/2),de=g*Math.sin(_e*Math.PI/2)+y;for(let ne=0,Ue=T.length;ne<Ue;ne++){let Te=N(T[ne],$[ne],de);Ae(Te.x,Te.y,-te)}for(let ne=0,Ue=D.length;ne<Ue;ne++){let Te=D[ne];ae=re[ne];for(let C=0,w=Te.length;C<w;C++){let X=N(Te[C],ae[C],de);Ae(X.x,X.y,-te)}}}let Z=g+y;for(let k=0;k<H;k++){let _e=f?N(b[k],pe[k],Z):b[k];M?(A.copy(U.normals[0]).multiplyScalar(_e.x),I.copy(U.binormals[0]).multiplyScalar(_e.y),F.copy(_[0]).add(A).add(I),Ae(F.x,F.y,F.z)):Ae(_e.x,_e.y,0)}for(let k=1;k<=h;k++)for(let _e=0;_e<H;_e++){let te=f?N(b[_e],pe[_e],Z):b[_e];M?(A.copy(U.normals[k]).multiplyScalar(te.x),I.copy(U.binormals[k]).multiplyScalar(te.y),F.copy(_[k]).add(A).add(I),Ae(F.x,F.y,F.z)):Ae(te.x,te.y,u/h*k)}for(let k=p-1;k>=0;k--){let _e=k/p,te=d*Math.cos(_e*Math.PI/2),de=g*Math.sin(_e*Math.PI/2)+y;for(let ne=0,Ue=T.length;ne<Ue;ne++){let Te=N(T[ne],$[ne],de);Ae(Te.x,Te.y,u+te)}for(let ne=0,Ue=D.length;ne<Ue;ne++){let Te=D[ne];ae=re[ne];for(let C=0,w=Te.length;C<w;C++){let X=N(Te[C],ae[C],de);M?Ae(X.x,X.y+_[h-1].y,_[h-1].x+te):Ae(X.x,X.y,u+te)}}}ie(),Ee();function ie(){let k=s.length/3;if(f){let _e=0,te=H*_e;for(let de=0;de<q;de++){let ne=V[de];Xe(ne[2]+te,ne[1]+te,ne[0]+te)}_e=h+p*2,te=H*_e;for(let de=0;de<q;de++){let ne=V[de];Xe(ne[0]+te,ne[1]+te,ne[2]+te)}}else{for(let _e=0;_e<q;_e++){let te=V[_e];Xe(te[2],te[1],te[0])}for(let _e=0;_e<q;_e++){let te=V[_e];Xe(te[0]+H*h,te[1]+H*h,te[2]+H*h)}}i.addGroup(k,s.length/3-k,0)}function Ee(){let k=s.length/3,_e=0;Re(T,_e),_e+=T.length;for(let te=0,de=D.length;te<de;te++){let ne=D[te];Re(ne,_e),_e+=ne.length}i.addGroup(k,s.length/3-k,1)}function Re(k,_e){let te=k.length;for(;--te>=0;){let de=te,ne=te-1;ne<0&&(ne=k.length-1);for(let Ue=0,Te=h+p*2;Ue<Te;Ue++){let C=H*Ue,w=H*(Ue+1),X=_e+de+C,ue=_e+ne+C,le=_e+ne+w,oe=_e+de+w;Ye(X,ue,le,oe)}}}function Ae(k,_e,te){l.push(k),l.push(_e),l.push(te)}function Xe(k,_e,te){Le(k),Le(_e),Le(te);let de=s.length/3,ne=x.generateTopUV(i,s,de-3,de-2,de-1);Ze(ne[0]),Ze(ne[1]),Ze(ne[2])}function Ye(k,_e,te,de){Le(k),Le(_e),Le(de),Le(_e),Le(te),Le(de);let ne=s.length/3,Ue=x.generateSideWallUV(i,s,ne-6,ne-3,ne-2,ne-1);Ze(Ue[0]),Ze(Ue[1]),Ze(Ue[3]),Ze(Ue[1]),Ze(Ue[2]),Ze(Ue[3])}function Le(k){s.push(l[k*3+0]),s.push(l[k*3+1]),s.push(l[k*3+2])}function Ze(k){r.push(k.x),r.push(k.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return cb(t,i,e)}static fromJSON(e,t){let i=[];for(let r=0,o=e.shapes.length;r<o;r++){let a=t[e.shapes[r]];i.push(a)}let s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new Kl[s.type]().fromJSON(s)),new n(i,e.options)}},lb={generateTopUV:function(n,e,t,i,s){let r=e[t*3],o=e[t*3+1],a=e[i*3],l=e[i*3+1],c=e[s*3],h=e[s*3+1];return[new j(r,o),new j(a,l),new j(c,h)]},generateSideWallUV:function(n,e,t,i,s,r){let o=e[t*3],a=e[t*3+1],l=e[t*3+2],c=e[i*3],h=e[i*3+1],u=e[i*3+2],f=e[s*3],d=e[s*3+1],g=e[s*3+2],y=e[r*3],p=e[r*3+1],m=e[r*3+2];return Math.abs(a-h)<Math.abs(o-c)?[new j(o,1-l),new j(c,1-u),new j(f,1-g),new j(y,1-m)]:[new j(a,1-l),new j(h,1-u),new j(d,1-g),new j(p,1-m)]}};function cb(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){let r=n[i];t.shapes.push(r.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var ua=class n extends bu{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},$l=class n extends Ft{constructor(e=.5,t=1,i=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:r,thetaLength:o},i=Math.max(3,i),s=Math.max(1,s);let a=[],l=[],c=[],h=[],u=e,f=(t-e)/s,d=new v,g=new j;for(let y=0;y<=s;y++){for(let p=0;p<=i;p++){let m=r+p/i*o;d.x=u*Math.cos(m),d.y=u*Math.sin(m),l.push(d.x,d.y,d.z),c.push(0,0,1),g.x=(d.x/t+1)/2,g.y=(d.y/t+1)/2,h.push(g.x,g.y)}u+=f}for(let y=0;y<s;y++){let p=y*(i+1);for(let m=0;m<i;m++){let x=m+p,_=x,M=x+i+1,U=x+i+2,I=x+1;a.push(_,M,I),a.push(M,U,I)}}this.setIndex(a),this.setAttribute("position",new et(l,3)),this.setAttribute("normal",new et(c,3)),this.setAttribute("uv",new et(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},fa=class n extends Ft{constructor(e=new Nn([new j(0,.5),new j(-.5,-.5),new j(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],s=[],r=[],o=[],a=0,l=0;if(Array.isArray(e)===!1)c(e);else for(let h=0;h<e.length;h++)c(e[h]),this.addGroup(a,l,h),a+=l,l=0;this.setIndex(i),this.setAttribute("position",new et(s,3)),this.setAttribute("normal",new et(r,3)),this.setAttribute("uv",new et(o,2));function c(h){let u=s.length/3,f=h.extractPoints(t),d=f.shape,g=f.holes;As.isClockWise(d)===!1&&(d=d.reverse());for(let p=0,m=g.length;p<m;p++){let x=g[p];As.isClockWise(x)===!0&&(g[p]=x.reverse())}let y=As.triangulateShape(d,g);for(let p=0,m=g.length;p<m;p++){let x=g[p];d=d.concat(x)}for(let p=0,m=d.length;p<m;p++){let x=d[p];s.push(x.x,x.y,0),r.push(0,0,1),o.push(x.x,x.y)}for(let p=0,m=y.length;p<m;p++){let x=y[p],_=x[0]+u,M=x[1]+u,U=x[2]+u;i.push(_,M,U),l+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return hb(t,e)}static fromJSON(e,t){let i=[];for(let s=0,r=e.shapes.length;s<r;s++){let o=t[e.shapes[s]];i.push(o)}return new n(i,e.curveSegments)}};function hb(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}var Ke=class n extends Ft{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,h=[],u=new v,f=new v,d=[],g=[],y=[],p=[];for(let m=0;m<=i;m++){let x=[],_=m/i,M=0;m===0&&o===0?M=.5/t:m===i&&l===Math.PI&&(M=-.5/t);for(let U=0;U<=t;U++){let I=U/t;u.x=-e*Math.cos(s+I*r)*Math.sin(o+_*a),u.y=e*Math.cos(o+_*a),u.z=e*Math.sin(s+I*r)*Math.sin(o+_*a),g.push(u.x,u.y,u.z),f.copy(u).normalize(),y.push(f.x,f.y,f.z),p.push(I+M,1-_),x.push(c++)}h.push(x)}for(let m=0;m<i;m++)for(let x=0;x<t;x++){let _=h[m][x+1],M=h[m][x],U=h[m+1][x],I=h[m+1][x+1];(m!==0||o>0)&&d.push(_,M,I),(m!==i-1||l<Math.PI)&&d.push(M,U,I)}this.setIndex(d),this.setAttribute("position",new et(g,3)),this.setAttribute("normal",new et(y,3)),this.setAttribute("uv",new et(p,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var An=class n extends Ft{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],h=new v,u=new v,f=new v;for(let d=0;d<=i;d++)for(let g=0;g<=s;g++){let y=g/s*r,p=d/i*Math.PI*2;u.x=(e+t*Math.cos(p))*Math.cos(y),u.y=(e+t*Math.cos(p))*Math.sin(y),u.z=t*Math.sin(p),a.push(u.x,u.y,u.z),h.x=e*Math.cos(y),h.y=e*Math.sin(y),f.subVectors(u,h).normalize(),l.push(f.x,f.y,f.z),c.push(g/s),c.push(d/i)}for(let d=1;d<=i;d++)for(let g=1;g<=s;g++){let y=(s+1)*d+g-1,p=(s+1)*(d-1)+g-1,m=(s+1)*(d-1)+g,x=(s+1)*d+g;o.push(y,p,x),o.push(p,m,x)}this.setIndex(o),this.setAttribute("position",new et(a,3)),this.setAttribute("normal",new et(l,3)),this.setAttribute("uv",new et(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var ao=class n extends Ft{constructor(e=new Zl(new v(-1,-1,0),new v(-1,1,0),new v(1,1,0)),t=64,i=1,s=8,r=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:r};let o=e.computeFrenetFrames(t,r);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let a=new v,l=new v,c=new j,h=new v,u=[],f=[],d=[],g=[];y(),this.setIndex(g),this.setAttribute("position",new et(u,3)),this.setAttribute("normal",new et(f,3)),this.setAttribute("uv",new et(d,2));function y(){for(let _=0;_<t;_++)p(_);p(r===!1?t:0),x(),m()}function p(_){h=e.getPointAt(_/t,h);let M=o.normals[_],U=o.binormals[_];for(let I=0;I<=s;I++){let A=I/s*Math.PI*2,F=Math.sin(A),S=-Math.cos(A);l.x=S*M.x+F*U.x,l.y=S*M.y+F*U.y,l.z=S*M.z+F*U.z,l.normalize(),f.push(l.x,l.y,l.z),a.x=h.x+i*l.x,a.y=h.y+i*l.y,a.z=h.z+i*l.z,u.push(a.x,a.y,a.z)}}function m(){for(let _=1;_<=t;_++)for(let M=1;M<=s;M++){let U=(s+1)*(_-1)+(M-1),I=(s+1)*_+(M-1),A=(s+1)*_+M,F=(s+1)*(_-1)+M;g.push(U,I,F),g.push(I,A,F)}}function x(){for(let _=0;_<=t;_++)for(let M=0;M<=s;M++)c.x=_/t,c.y=M/s,d.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new Kl[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};var jl=class extends Bi{constructor(e){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new ge(0),this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.fog=e.fog,this}},Ql=class extends nn{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},fi=class extends Bi{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new ge(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new ge(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Op,this.normalScale=new j(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},Be=class extends fi{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new j(1,1),this.clearcoatNormalMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return en(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(t){this.ior=(1+.4*t)/(1-.4*t)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessRange=[100,400],this.iridescenceThicknessMap=null,this.sheenColor=new ge(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new ge(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new ge(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._iridescence=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}copy(e){return super.copy(e),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessRange=[...e.iridescenceThicknessRange],this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}};function Sl(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function ub(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var lo=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},Su=class extends lo{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Ed,endingEnd:Ed}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case Sd:r=e,a=2*t-i;break;case wd:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case Sd:o=e,l=2*i-t;break;case wd:o=1,l=i+s[1]-s[0];break;default:o=e-1,l=t}let c=(i-t)*.5,h=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(l-i),this._offsetPrev=r*h,this._offsetNext=o*h}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=this._offsetPrev,u=this._offsetNext,f=this._weightPrev,d=this._weightNext,g=(i-t)/(s-t),y=g*g,p=y*g,m=-f*p+2*f*y-f*g,x=(1+f)*p+(-1.5-2*f)*y+(-.5+f)*g+1,_=(-1-d)*p+(1.5+d)*y+.5*g,M=d*p-d*y;for(let U=0;U!==a;++U)r[U]=m*o[h+U]+x*o[c+U]+_*o[l+U]+M*o[u+U];return r}},wu=class extends lo{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=e*a,c=l-a,h=(i-t)/(s-t),u=1-h;for(let f=0;f!==a;++f)r[f]=o[c+f]*u+o[l+f]*h;return r}},Tu=class extends lo{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},Si=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=Sl(t,this.TimeBufferType),this.values=Sl(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:Sl(e.times,Array),values:Sl(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Tu(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new wu(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new Su(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Tl:t=this.InterpolantFactoryMethodDiscrete;break;case Al:t=this.InterpolantFactoryMethodLinear;break;case yh:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Tl;case this.InterpolantFactoryMethodLinear:return Al;case this.InterpolantFactoryMethodSmooth:return yh}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),e=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),e=!1;break}o=l}if(s!==void 0&&ub(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===yh,r=e.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=e[a],h=e[a+1];if(c!==h&&(a!==1||c!==e[0]))if(s)l=!0;else{let u=a*i,f=u-i,d=u+i;for(let g=0;g!==i;++g){let y=t[u+g];if(y!==t[f+g]||y!==t[d+g]){l=!0;break}}}if(l){if(a!==o){e[o]=e[a];let u=a*i,f=o*i;for(let d=0;d!==i;++d)t[f+d]=t[u+d]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)t[l+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};Si.prototype.TimeBufferType=Float32Array;Si.prototype.ValueBufferType=Float32Array;Si.prototype.DefaultInterpolation=Al;var ur=class extends Si{};ur.prototype.ValueTypeName="bool";ur.prototype.ValueBufferType=Array;ur.prototype.DefaultInterpolation=Tl;ur.prototype.InterpolantFactoryMethodLinear=void 0;ur.prototype.InterpolantFactoryMethodSmooth=void 0;var Au=class extends Si{};Au.prototype.ValueTypeName="color";var Ru=class extends Si{};Ru.prototype.ValueTypeName="number";var Cu=class extends lo{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-t)/(s-t),c=e*a;for(let h=c+a;c!==h;c+=4)rn.slerpFlat(r,0,o,c-a,o,c,l);return r}},da=class extends Si{InterpolantFactoryMethodLinear(e){return new Cu(this.times,this.values,this.getValueSize(),e)}};da.prototype.ValueTypeName="quaternion";da.prototype.DefaultInterpolation=Al;da.prototype.InterpolantFactoryMethodSmooth=void 0;var fr=class extends Si{};fr.prototype.ValueTypeName="string";fr.prototype.ValueBufferType=Array;fr.prototype.DefaultInterpolation=Tl;fr.prototype.InterpolantFactoryMethodLinear=void 0;fr.prototype.InterpolantFactoryMethodSmooth=void 0;var Pu=class extends Si{};Pu.prototype.ValueTypeName="vector";var Iu=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(h){a++,r===!1&&s.onStart!==void 0&&s.onStart(h,o,a),r=!0},this.itemEnd=function(h){o++,s.onProgress!==void 0&&s.onProgress(h,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,u){return c.push(h,u),this},this.removeHandler=function(h){let u=c.indexOf(h);return u!==-1&&c.splice(u,2),this},this.getHandler=function(h){for(let u=0,f=c.length;u<f;u+=2){let d=c[u],g=c[u+1];if(d.global&&(d.lastIndex=0),d.test(h))return g}return null}}},fb=new Iu,Lu=class{constructor(e){this.manager=e!==void 0?e:fb,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Lu.DEFAULT_MATERIAL_NAME="__DEFAULT";var pa=class extends pn{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new ge(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),t}},ec=class extends pa{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(pn.DEFAULT_UP),this.updateMatrix(),this.groundColor=new ge(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Xh=new bt,bp=new v,Mp=new v,tc=class{constructor(e){this.camera=e,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new j(512,512),this.map=null,this.mapPass=null,this.matrix=new bt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new sa,this._frameExtents=new j(1,1),this._viewportCount=1,this._viewports=[new Ht(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;bp.setFromMatrixPosition(e.matrixWorld),t.position.copy(bp),Mp.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Mp),t.updateMatrixWorld(),Xh.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Xh),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Xh)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var Ep=new bt,Yo=new v,qh=new v,Du=class extends tc{constructor(){super(new Sn(90,1,.5,500)),this.isPointLightShadow=!0,this._frameExtents=new j(4,2),this._viewportCount=6,this._viewports=[new Ht(2,1,1,1),new Ht(0,1,1,1),new Ht(3,1,1,1),new Ht(1,1,1,1),new Ht(3,0,1,1),new Ht(1,0,1,1)],this._cubeDirections=[new v(1,0,0),new v(-1,0,0),new v(0,0,1),new v(0,0,-1),new v(0,1,0),new v(0,-1,0)],this._cubeUps=[new v(0,1,0),new v(0,1,0),new v(0,1,0),new v(0,1,0),new v(0,0,1),new v(0,0,-1)]}updateMatrices(e,t=0){let i=this.camera,s=this.matrix,r=e.distance||i.far;r!==i.far&&(i.far=r,i.updateProjectionMatrix()),Yo.setFromMatrixPosition(e.matrixWorld),i.position.copy(Yo),qh.copy(i.position),qh.add(this._cubeDirections[t]),i.up.copy(this._cubeUps[t]),i.lookAt(qh),i.updateMatrixWorld(),s.makeTranslation(-Yo.x,-Yo.y,-Yo.z),Ep.multiplyMatrices(i.projectionMatrix,i.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Ep)}},dr=class extends pa{constructor(e,t,i=0,s=2){super(e,t),this.isPointLight=!0,this.type="PointLight",this.distance=i,this.decay=s,this.shadow=new Du}get power(){return this.intensity*4*Math.PI}set power(e){this.intensity=e/(4*Math.PI)}dispose(){this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.distance=e.distance,this.decay=e.decay,this.shadow=e.shadow.clone(),this}},Uu=class extends tc{constructor(){super(new io(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},co=class extends pa{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(pn.DEFAULT_UP),this.updateMatrix(),this.target=new pn,this.shadow=new Uu}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var nc=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Sp(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=Sp();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function Sp(){return(typeof performance>"u"?Date:performance).now()}var Zu="\\[\\]\\.:\\/",db=new RegExp("["+Zu+"]","g"),Ju="[^"+Zu+"]",pb="[^"+Zu.replace("\\.","")+"]",mb=/((?:WC+[\/:])*)/.source.replace("WC",Ju),gb=/(WCOD+)?/.source.replace("WCOD",pb),yb=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Ju),_b=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Ju),vb=new RegExp("^"+mb+gb+yb+_b+"$"),xb=["material","materials","bones","map"],Nu=class{constructor(e,t,i){let s=i||Bt.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},Bt=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(db,"")}static parseTrackName(e){let t=vb.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);xb.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let l=i(a.children);if(l)return l}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let h=0;h<e.length;h++)if(e[h].name===c){c=h;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Bt.Composite=Nu;Bt.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Bt.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Bt.prototype.GetterByBindingType=[Bt.prototype._getValue_direct,Bt.prototype._getValue_array,Bt.prototype._getValue_arrayElement,Bt.prototype._getValue_toArray];Bt.prototype.SetterByBindingTypeAndVersioning=[[Bt.prototype._setValue_direct,Bt.prototype._setValue_direct_setNeedsUpdate,Bt.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Bt.prototype._setValue_array,Bt.prototype._setValue_array_setNeedsUpdate,Bt.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Bt.prototype._setValue_arrayElement,Bt.prototype._setValue_arrayElement_setNeedsUpdate,Bt.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Bt.prototype._setValue_fromArray,Bt.prototype._setValue_fromArray_setNeedsUpdate,Bt.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var $M=new Float32Array(1);var ic=class{constructor(e,t,i=0,s=1/0){this.ray=new or(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new ia,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}intersectObject(e,t=!0,i=[]){return zu(e,this,i,t),i.sort(wp),i}intersectObjects(e,t=!0,i=[]){for(let s=0,r=e.length;s<r;s++)zu(e[s],this,i,t);return i.sort(wp),i}};function wp(n,e){return n.distance-e.distance}function zu(n,e,t,i){if(n.layers.test(e.layers)&&n.raycast(e,t),i===!0){let s=n.children;for(let r=0,o=s.length;r<o;r++)zu(s[r],e,t,!0)}}var wi=class{constructor(e=1,t=0,i=0){return this.radius=e,this.phi=t,this.theta=i,this}set(e,t,i){return this.radius=e,this.phi=t,this.theta=i,this}copy(e){return this.radius=e.radius,this.phi=e.phi,this.theta=e.theta,this}makeSafe(){return this.phi=Math.max(1e-6,Math.min(Math.PI-1e-6,this.phi)),this}setFromVector3(e){return this.setFromCartesianCoords(e.x,e.y,e.z)}setFromCartesianCoords(e,t,i){return this.radius=Math.sqrt(e*e+t*t+i*i),this.radius===0?(this.theta=0,this.phi=0):(this.theta=Math.atan2(e,i),this.phi=Math.acos(en(t/this.radius,-1,1))),this}clone(){return new this.constructor().copy(this)}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Ou}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Ou);var jp={type:"change"},Ku={type:"start"},Qp={type:"end"},cc=new or,e0=new Yn,Mb=Math.cos(70*oc.DEG2RAD),hc=class extends Fi{constructor(e,t){super(),this.object=e,this.domElement=t,this.domElement.style.touchAction="none",this.enabled=!0,this.target=new v,this.cursor=new v,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:pr.ROTATE,MIDDLE:pr.DOLLY,RIGHT:pr.PAN},this.touches={ONE:mr.ROTATE,TWO:mr.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this.getPolarAngle=function(){return a.phi},this.getAzimuthalAngle=function(){return a.theta},this.getDistance=function(){return this.object.position.distanceTo(this.target)},this.listenToKeyEvents=function(z){z.addEventListener("keydown",oe),this._domElementKeyEvents=z},this.stopListenToKeyEvents=function(){this._domElementKeyEvents.removeEventListener("keydown",oe),this._domElementKeyEvents=null},this.saveState=function(){i.target0.copy(i.target),i.position0.copy(i.object.position),i.zoom0=i.object.zoom},this.reset=function(){i.target.copy(i.target0),i.object.position.copy(i.position0),i.object.zoom=i.zoom0,i.object.updateProjectionMatrix(),i.dispatchEvent(jp),i.update(),r=s.NONE},this.update=function(){let z=new v,he=new rn().setFromUnitVectors(e.up,new v(0,1,0)),Me=he.clone().invert(),me=new v,Ne=new rn,ct=new v,gt=2*Math.PI;return function(be=null){let B=i.object.position;z.copy(B).sub(i.target),z.applyQuaternion(he),a.setFromVector3(z),i.autoRotate&&r===s.NONE&&D(S(be)),i.enableDamping?(a.theta+=l.theta*i.dampingFactor,a.phi+=l.phi*i.dampingFactor):(a.theta+=l.theta,a.phi+=l.phi);let ve=i.minAzimuthAngle,xe=i.maxAzimuthAngle;isFinite(ve)&&isFinite(xe)&&(ve<-Math.PI?ve+=gt:ve>Math.PI&&(ve-=gt),xe<-Math.PI?xe+=gt:xe>Math.PI&&(xe-=gt),ve<=xe?a.theta=Math.max(ve,Math.min(xe,a.theta)):a.theta=a.theta>(ve+xe)/2?Math.max(ve,a.theta):Math.min(xe,a.theta)),a.phi=Math.max(i.minPolarAngle,Math.min(i.maxPolarAngle,a.phi)),a.makeSafe(),i.enableDamping===!0?i.target.addScaledVector(h,i.dampingFactor):i.target.add(h),i.target.sub(i.cursor),i.target.clampLength(i.minTargetRadius,i.maxTargetRadius),i.target.add(i.cursor),i.zoomToCursor&&I||i.object.isOrthographicCamera?a.radius=$(a.radius):a.radius=$(a.radius*c),z.setFromSpherical(a),z.applyQuaternion(Me),B.copy(i.target).add(z),i.object.lookAt(i.target),i.enableDamping===!0?(l.theta*=1-i.dampingFactor,l.phi*=1-i.dampingFactor,h.multiplyScalar(1-i.dampingFactor)):(l.set(0,0,0),h.set(0,0,0));let Ge=!1;if(i.zoomToCursor&&I){let ze=null;if(i.object.isPerspectiveCamera){let xt=z.length();ze=$(xt*c);let St=xt-ze;i.object.position.addScaledVector(M,St),i.object.updateMatrixWorld()}else if(i.object.isOrthographicCamera){let xt=new v(U.x,U.y,0);xt.unproject(i.object),i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Ge=!0;let St=new v(U.x,U.y,0);St.unproject(i.object),i.object.position.sub(St).add(xt),i.object.updateMatrixWorld(),ze=z.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),i.zoomToCursor=!1;ze!==null&&(this.screenSpacePanning?i.target.set(0,0,-1).transformDirection(i.object.matrix).multiplyScalar(ze).add(i.object.position):(cc.origin.copy(i.object.position),cc.direction.set(0,0,-1).transformDirection(i.object.matrix),Math.abs(i.object.up.dot(cc.direction))<Mb?e.lookAt(i.target):(e0.setFromNormalAndCoplanarPoint(i.object.up,i.target),cc.intersectPlane(e0,i.target))))}else i.object.isOrthographicCamera&&(i.object.zoom=Math.max(i.minZoom,Math.min(i.maxZoom,i.object.zoom/c)),i.object.updateProjectionMatrix(),Ge=!0);return c=1,I=!1,Ge||me.distanceToSquared(i.object.position)>o||8*(1-Ne.dot(i.object.quaternion))>o||ct.distanceToSquared(i.target)>0?(i.dispatchEvent(jp),me.copy(i.object.position),Ne.copy(i.object.quaternion),ct.copy(i.target),!0):!1}}(),this.dispose=function(){i.domElement.removeEventListener("contextmenu",Ce),i.domElement.removeEventListener("pointerdown",Te),i.domElement.removeEventListener("pointercancel",w),i.domElement.removeEventListener("wheel",le),i.domElement.removeEventListener("pointermove",C),i.domElement.removeEventListener("pointerup",w),i._domElementKeyEvents!==null&&(i._domElementKeyEvents.removeEventListener("keydown",oe),i._domElementKeyEvents=null)};let i=this,s={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},r=s.NONE,o=1e-6,a=new wi,l=new wi,c=1,h=new v,u=new j,f=new j,d=new j,g=new j,y=new j,p=new j,m=new j,x=new j,_=new j,M=new v,U=new j,I=!1,A=[],F={};function S(z){return z!==null?2*Math.PI/60*i.autoRotateSpeed*z:2*Math.PI/60/60*i.autoRotateSpeed}function b(z){let he=Math.abs(z)/(100*(window.devicePixelRatio|0));return Math.pow(.95,i.zoomSpeed*he)}function D(z){l.theta-=z}function L(z){l.phi-=z}let V=function(){let z=new v;return function(Me,me){z.setFromMatrixColumn(me,0),z.multiplyScalar(-Me),h.add(z)}}(),T=function(){let z=new v;return function(Me,me){i.screenSpacePanning===!0?z.setFromMatrixColumn(me,1):(z.setFromMatrixColumn(me,0),z.crossVectors(i.object.up,z)),z.multiplyScalar(Me),h.add(z)}}(),N=function(){let z=new v;return function(Me,me){let Ne=i.domElement;if(i.object.isPerspectiveCamera){let ct=i.object.position;z.copy(ct).sub(i.target);let gt=z.length();gt*=Math.tan(i.object.fov/2*Math.PI/180),V(2*Me*gt/Ne.clientHeight,i.object.matrix),T(2*me*gt/Ne.clientHeight,i.object.matrix)}else i.object.isOrthographicCamera?(V(Me*(i.object.right-i.object.left)/i.object.zoom/Ne.clientWidth,i.object.matrix),T(me*(i.object.top-i.object.bottom)/i.object.zoom/Ne.clientHeight,i.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),i.enablePan=!1)}}();function H(z){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c/=z:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function q(z){i.object.isPerspectiveCamera||i.object.isOrthographicCamera?c*=z:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),i.enableZoom=!1)}function Q(z,he){if(!i.zoomToCursor)return;I=!0;let Me=i.domElement.getBoundingClientRect(),me=z-Me.left,Ne=he-Me.top,ct=Me.width,gt=Me.height;U.x=me/ct*2-1,U.y=-(Ne/gt)*2+1,M.set(U.x,U.y,1).unproject(i.object).sub(i.object.position).normalize()}function $(z){return Math.max(i.minDistance,Math.min(i.maxDistance,z))}function re(z){u.set(z.clientX,z.clientY)}function ae(z){Q(z.clientX,z.clientX),m.set(z.clientX,z.clientY)}function pe(z){g.set(z.clientX,z.clientY)}function Z(z){f.set(z.clientX,z.clientY),d.subVectors(f,u).multiplyScalar(i.rotateSpeed);let he=i.domElement;D(2*Math.PI*d.x/he.clientHeight),L(2*Math.PI*d.y/he.clientHeight),u.copy(f),i.update()}function ie(z){x.set(z.clientX,z.clientY),_.subVectors(x,m),_.y>0?H(b(_.y)):_.y<0&&q(b(_.y)),m.copy(x),i.update()}function Ee(z){y.set(z.clientX,z.clientY),p.subVectors(y,g).multiplyScalar(i.panSpeed),N(p.x,p.y),g.copy(y),i.update()}function Re(z){Q(z.clientX,z.clientY),z.deltaY<0?q(b(z.deltaY)):z.deltaY>0&&H(b(z.deltaY)),i.update()}function Ae(z){let he=!1;switch(z.code){case i.keys.UP:z.ctrlKey||z.metaKey||z.shiftKey?L(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(0,i.keyPanSpeed),he=!0;break;case i.keys.BOTTOM:z.ctrlKey||z.metaKey||z.shiftKey?L(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(0,-i.keyPanSpeed),he=!0;break;case i.keys.LEFT:z.ctrlKey||z.metaKey||z.shiftKey?D(2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(i.keyPanSpeed,0),he=!0;break;case i.keys.RIGHT:z.ctrlKey||z.metaKey||z.shiftKey?D(-2*Math.PI*i.rotateSpeed/i.domElement.clientHeight):N(-i.keyPanSpeed,0),he=!0;break}he&&(z.preventDefault(),i.update())}function Xe(z){if(A.length===1)u.set(z.pageX,z.pageY);else{let he=lt(z),Me=.5*(z.pageX+he.x),me=.5*(z.pageY+he.y);u.set(Me,me)}}function Ye(z){if(A.length===1)g.set(z.pageX,z.pageY);else{let he=lt(z),Me=.5*(z.pageX+he.x),me=.5*(z.pageY+he.y);g.set(Me,me)}}function Le(z){let he=lt(z),Me=z.pageX-he.x,me=z.pageY-he.y,Ne=Math.sqrt(Me*Me+me*me);m.set(0,Ne)}function Ze(z){i.enableZoom&&Le(z),i.enablePan&&Ye(z)}function k(z){i.enableZoom&&Le(z),i.enableRotate&&Xe(z)}function _e(z){if(A.length==1)f.set(z.pageX,z.pageY);else{let Me=lt(z),me=.5*(z.pageX+Me.x),Ne=.5*(z.pageY+Me.y);f.set(me,Ne)}d.subVectors(f,u).multiplyScalar(i.rotateSpeed);let he=i.domElement;D(2*Math.PI*d.x/he.clientHeight),L(2*Math.PI*d.y/he.clientHeight),u.copy(f)}function te(z){if(A.length===1)y.set(z.pageX,z.pageY);else{let he=lt(z),Me=.5*(z.pageX+he.x),me=.5*(z.pageY+he.y);y.set(Me,me)}p.subVectors(y,g).multiplyScalar(i.panSpeed),N(p.x,p.y),g.copy(y)}function de(z){let he=lt(z),Me=z.pageX-he.x,me=z.pageY-he.y,Ne=Math.sqrt(Me*Me+me*me);x.set(0,Ne),_.set(0,Math.pow(x.y/m.y,i.zoomSpeed)),H(_.y),m.copy(x);let ct=(z.pageX+he.x)*.5,gt=(z.pageY+he.y)*.5;Q(ct,gt)}function ne(z){i.enableZoom&&de(z),i.enablePan&&te(z)}function Ue(z){i.enableZoom&&de(z),i.enableRotate&&_e(z)}function Te(z){i.enabled!==!1&&(A.length===0&&(i.domElement.setPointerCapture(z.pointerId),i.domElement.addEventListener("pointermove",C),i.domElement.addEventListener("pointerup",w)),Fe(z),z.pointerType==="touch"?Ie(z):X(z))}function C(z){i.enabled!==!1&&(z.pointerType==="touch"?we(z):ue(z))}function w(z){je(z),A.length===0&&(i.domElement.releasePointerCapture(z.pointerId),i.domElement.removeEventListener("pointermove",C),i.domElement.removeEventListener("pointerup",w)),i.dispatchEvent(Qp),r=s.NONE}function X(z){let he;switch(z.button){case 0:he=i.mouseButtons.LEFT;break;case 1:he=i.mouseButtons.MIDDLE;break;case 2:he=i.mouseButtons.RIGHT;break;default:he=-1}switch(he){case pr.DOLLY:if(i.enableZoom===!1)return;ae(z),r=s.DOLLY;break;case pr.ROTATE:if(z.ctrlKey||z.metaKey||z.shiftKey){if(i.enablePan===!1)return;pe(z),r=s.PAN}else{if(i.enableRotate===!1)return;re(z),r=s.ROTATE}break;case pr.PAN:if(z.ctrlKey||z.metaKey||z.shiftKey){if(i.enableRotate===!1)return;re(z),r=s.ROTATE}else{if(i.enablePan===!1)return;pe(z),r=s.PAN}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Ku)}function ue(z){switch(r){case s.ROTATE:if(i.enableRotate===!1)return;Z(z);break;case s.DOLLY:if(i.enableZoom===!1)return;ie(z);break;case s.PAN:if(i.enablePan===!1)return;Ee(z);break}}function le(z){i.enabled===!1||i.enableZoom===!1||r!==s.NONE||(z.preventDefault(),i.dispatchEvent(Ku),Re(z),i.dispatchEvent(Qp))}function oe(z){i.enabled===!1||i.enablePan===!1||Ae(z)}function Ie(z){switch(ce(z),A.length){case 1:switch(i.touches.ONE){case mr.ROTATE:if(i.enableRotate===!1)return;Xe(z),r=s.TOUCH_ROTATE;break;case mr.PAN:if(i.enablePan===!1)return;Ye(z),r=s.TOUCH_PAN;break;default:r=s.NONE}break;case 2:switch(i.touches.TWO){case mr.DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;Ze(z),r=s.TOUCH_DOLLY_PAN;break;case mr.DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;k(z),r=s.TOUCH_DOLLY_ROTATE;break;default:r=s.NONE}break;default:r=s.NONE}r!==s.NONE&&i.dispatchEvent(Ku)}function we(z){switch(ce(z),r){case s.TOUCH_ROTATE:if(i.enableRotate===!1)return;_e(z),i.update();break;case s.TOUCH_PAN:if(i.enablePan===!1)return;te(z),i.update();break;case s.TOUCH_DOLLY_PAN:if(i.enableZoom===!1&&i.enablePan===!1)return;ne(z),i.update();break;case s.TOUCH_DOLLY_ROTATE:if(i.enableZoom===!1&&i.enableRotate===!1)return;Ue(z),i.update();break;default:r=s.NONE}}function Ce(z){i.enabled!==!1&&z.preventDefault()}function Fe(z){A.push(z.pointerId)}function je(z){delete F[z.pointerId];for(let he=0;he<A.length;he++)if(A[he]==z.pointerId){A.splice(he,1);return}}function ce(z){let he=F[z.pointerId];he===void 0&&(he=new j,F[z.pointerId]=he),he.set(z.pageX,z.pageY)}function lt(z){let he=z.pointerId===A[0]?A[1]:A[0];return F[he]}i.domElement.addEventListener("contextmenu",Ce),i.domElement.addEventListener("pointerdown",Te),i.domElement.addEventListener("pointercancel",w),i.domElement.addEventListener("wheel",le,{passive:!1}),this.update()}};var ga=new v;function di(n,e,t,i,s,r){let o=2*Math.PI*s/4,a=Math.max(r-2*s,0),l=Math.PI/4;ga.copy(e),ga[i]=0,ga.normalize();let c=.5*o/(o+a),h=1-ga.angleTo(n)/l;return Math.sign(ga[t])===1?h*c:a/(o+a)+c+c*(1-h)}var He=class extends hi{constructor(e=1,t=1,i=1,s=2,r=.1){if(s=s*2+1,r=Math.min(e/2,t/2,i/2,r),super(1,1,1,s,s,s),s===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let a=new v,l=new v,c=new v(e,t,i).divideScalar(2).subScalar(r),h=this.attributes.position.array,u=this.attributes.normal.array,f=this.attributes.uv.array,d=h.length/6,g=new v,y=.5/s;for(let p=0,m=0;p<h.length;p+=3,m+=2)switch(a.fromArray(h,p),l.copy(a),l.x-=Math.sign(l.x)*y,l.y-=Math.sign(l.y)*y,l.z-=Math.sign(l.z)*y,l.normalize(),h[p+0]=c.x*Math.sign(a.x)+l.x*r,h[p+1]=c.y*Math.sign(a.y)+l.y*r,h[p+2]=c.z*Math.sign(a.z)+l.z*r,u[p+0]=l.x,u[p+1]=l.y,u[p+2]=l.z,Math.floor(p/d)){case 0:g.set(1,0,0),f[m+0]=di(g,l,"z","y",r,i),f[m+1]=1-di(g,l,"y","z",r,t);break;case 1:g.set(-1,0,0),f[m+0]=1-di(g,l,"z","y",r,i),f[m+1]=1-di(g,l,"y","z",r,t);break;case 2:g.set(0,1,0),f[m+0]=1-di(g,l,"x","z",r,e),f[m+1]=di(g,l,"z","x",r,i);break;case 3:g.set(0,-1,0),f[m+0]=1-di(g,l,"x","z",r,e),f[m+1]=1-di(g,l,"z","x",r,i);break;case 4:g.set(0,0,1),f[m+0]=1-di(g,l,"x","y",r,e),f[m+1]=1-di(g,l,"y","x",r,t);break;case 5:g.set(0,0,-1),f[m+0]=di(g,l,"x","y",r,e),f[m+1]=1-di(g,l,"y","x",r,t);break}}};var uc=class extends ro{constructor(e=null){super();let t=new hi;t.deleteAttribute("uv");let i=new fi({side:sn}),s=new fi,r=5;e!==null&&e._useLegacyLights===!1&&(r=900);let o=new dr(16777215,r,28,2);o.position.set(.418,16.199,.3),this.add(o);let a=new it(t,i);a.position.set(-.757,13.219,.717),a.scale.set(31.713,28.305,28.591),this.add(a);let l=new it(t,s);l.position.set(-10.906,2.009,1.846),l.rotation.set(0,-.195,0),l.scale.set(2.328,7.905,4.651),this.add(l);let c=new it(t,s);c.position.set(-5.607,-.754,-.758),c.rotation.set(0,.994,0),c.scale.set(1.97,1.534,3.955),this.add(c);let h=new it(t,s);h.position.set(6.167,.857,7.803),h.rotation.set(0,.561,0),h.scale.set(3.927,6.285,3.687),this.add(h);let u=new it(t,s);u.position.set(-2.017,.018,6.124),u.rotation.set(0,.333,0),u.scale.set(2.002,4.566,2.064),this.add(u);let f=new it(t,s);f.position.set(2.291,-.756,-2.621),f.rotation.set(0,-.286,0),f.scale.set(1.546,1.552,1.496),this.add(f);let d=new it(t,s);d.position.set(-2.193,-.369,-5.547),d.rotation.set(0,.516,0),d.scale.set(3.875,3.487,2.986),this.add(d);let g=new it(t,uo(50));g.position.set(-16.116,14.37,8.208),g.scale.set(.1,2.428,2.739),this.add(g);let y=new it(t,uo(50));y.position.set(-16.109,18.021,-8.207),y.scale.set(.1,2.425,2.751),this.add(y);let p=new it(t,uo(17));p.position.set(14.904,12.198,-1.832),p.scale.set(.15,4.265,6.331),this.add(p);let m=new it(t,uo(43));m.position.set(-.462,8.89,14.52),m.scale.set(4.38,5.441,.088),this.add(m);let x=new it(t,uo(20));x.position.set(3.235,11.486,-12.541),x.scale.set(2.5,2,.1),this.add(x);let _=new it(t,uo(100));_.position.set(0,20,0),_.scale.set(1,.1,1),this.add(_)}dispose(){let e=new Set;this.traverse(t=>{t.isMesh&&(e.add(t.geometry),e.add(t.material))});for(let t of e)t.dispose()}};function uo(n){let e=new tn;return e.color.setScalar(n),e}var fc={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};var Jn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},Eb=new io(-1,1,1,-1,0,1),$u=class extends Ft{constructor(){super(),this.setAttribute("position",new et([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new et([0,2,0,0,2,0],2))}},Sb=new $u,Ls=class{constructor(e){this._mesh=new it(Sb,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Eb)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var fo=class extends Jn{constructor(e,t){super(),this.textureID=t!==void 0?t:"tDiffuse",e instanceof nn?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=Is.clone(e.uniforms),this.material=new nn({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this.fsQuad=new Ls(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this.fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};var ya=class extends Jn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let s=e.getContext(),r=e.state;r.buffers.color.setMask(!1),r.buffers.depth.setMask(!1),r.buffers.color.setLocked(!0),r.buffers.depth.setLocked(!0);let o,a;this.inverse?(o=0,a=1):(o=1,a=0),r.buffers.stencil.setTest(!0),r.buffers.stencil.setOp(s.REPLACE,s.REPLACE,s.REPLACE),r.buffers.stencil.setFunc(s.ALWAYS,o,4294967295),r.buffers.stencil.setClear(a),r.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),r.buffers.color.setLocked(!1),r.buffers.depth.setLocked(!1),r.buffers.color.setMask(!0),r.buffers.depth.setMask(!0),r.buffers.stencil.setLocked(!1),r.buffers.stencil.setFunc(s.EQUAL,1,4294967295),r.buffers.stencil.setOp(s.KEEP,s.KEEP,s.KEEP),r.buffers.stencil.setLocked(!0)}},dc=class extends Jn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var _a=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new j);this._width=i.width,this._height=i.height,t=new dn(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Zn}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new fo(fc),this.copyPass.material.blending=Ui,this.clock=new nc}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){e===void 0&&(e=this.clock.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let s=0,r=this.passes.length;s<r;s++){let o=this.passes[s];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(s),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let a=this.renderer.getContext(),l=this.renderer.state.buffers.stencil;l.setFunc(a.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),l.setFunc(a.EQUAL,1,4294967295)}this.swapBuffers()}ya!==void 0&&(o instanceof ya?i=!0:o instanceof dc&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new j);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,s=this._height*this._pixelRatio;this.renderTarget1.setSize(i,s),this.renderTarget2.setSize(i,s);for(let r=0;r<this.passes.length;r++)this.passes[r].setSize(i,s)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var va=class extends Jn{constructor(e,t,i=null,s=null,r=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=s,this.clearAlpha=r,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this._oldClearColor=new ge}render(e,t,i){let s=e.autoClear;e.autoClear=!1;let r,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor)),this.clearAlpha!==null&&(r=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(r),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=s}};var t0={name:"LuminosityHighPassShader",shaderID:"luminosityHighPass",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new ge(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};var po=class n extends Jn{constructor(e,t,i,s){super(),this.strength=t!==void 0?t:1,this.radius=i,this.threshold=s,this.resolution=e!==void 0?new j(e.x,e.y):new j(256,256),this.clearColor=new ge(0,0,0),this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new dn(r,o,{type:Zn}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let u=0;u<this.nMips;u++){let f=new dn(r,o,{type:Zn});f.texture.name="UnrealBloomPass.h"+u,f.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(f);let d=new dn(r,o,{type:Zn});d.texture.name="UnrealBloomPass.v"+u,d.texture.generateMipmaps=!1,this.renderTargetsVertical.push(d),r=Math.round(r/2),o=Math.round(o/2)}let a=t0;this.highPassUniforms=Is.clone(a.uniforms),this.highPassUniforms.luminosityThreshold.value=s,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new nn({uniforms:this.highPassUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader}),this.separableBlurMaterials=[];let l=[3,5,7,9,11];r=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let u=0;u<this.nMips;u++)this.separableBlurMaterials.push(this.getSeperableBlurMaterial(l[u])),this.separableBlurMaterials[u].uniforms.invSize.value=new j(1/r,1/o),r=Math.round(r/2),o=Math.round(o/2);this.compositeMaterial=this.getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors;let h=fc;this.copyUniforms=Is.clone(h.uniforms),this.blendMaterial=new nn({uniforms:this.copyUniforms,vertexShader:h.vertexShader,fragmentShader:h.fragmentShader,blending:Oi,depthTest:!1,depthWrite:!1,transparent:!0}),this.enabled=!0,this.needsSwap=!1,this._oldClearColor=new ge,this.oldClearAlpha=1,this.basic=new tn,this.fsQuad=new Ls(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this.basic.dispose(),this.fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),s=Math.round(t/2);this.renderTargetBright.setSize(i,s);for(let r=0;r<this.nMips;r++)this.renderTargetsHorizontal[r].setSize(i,s),this.renderTargetsVertical[r].setSize(i,s),this.separableBlurMaterials[r].uniforms.invSize.value=new j(1/i,1/s),i=Math.round(i/2),s=Math.round(s/2)}render(e,t,i,s,r){e.getClearColor(this._oldClearColor),this.oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),r&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this.fsQuad.material=this.basic,this.basic.map=i.texture,e.setRenderTarget(null),e.clear(),this.fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this.fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this.fsQuad.render(e);let a=this.renderTargetBright;for(let l=0;l<this.nMips;l++)this.fsQuad.material=this.separableBlurMaterials[l],this.separableBlurMaterials[l].uniforms.colorTexture.value=a.texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[l]),e.clear(),this.fsQuad.render(e),this.separableBlurMaterials[l].uniforms.colorTexture.value=this.renderTargetsHorizontal[l].texture,this.separableBlurMaterials[l].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[l]),e.clear(),this.fsQuad.render(e),a=this.renderTargetsVertical[l];this.fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this.fsQuad.render(e),this.fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,r&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(i),this.fsQuad.render(e)),e.setClearColor(this._oldClearColor,this.oldClearAlpha),e.autoClear=o}getSeperableBlurMaterial(e){let t=[];for(let i=0;i<e;i++)t.push(.39894*Math.exp(-.5*i*i/(e*e))/e);return new nn({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new j(.5,.5)},direction:{value:new j(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`varying vec2 vUv;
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
				}`})}getCompositeMaterial(e){return new nn({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`varying vec2 vUv;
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
				}`})}};po.BlurDirectionX=new j(1,0);po.BlurDirectionY=new j(0,1);var n0={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};var pc=class extends Jn{constructor(){super();let e=n0;this.uniforms=Is.clone(e.uniforms),this.material=new Ql({name:e.name,uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader}),this.fsQuad=new Ls(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},wt.getTransfer(this._outputColorSpace)===Dt&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===ku?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===Bu?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===Hu?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===ma?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Vu&&(this.material.defines.AGX_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this.fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this.fsQuad.render(e))}dispose(){this.material.dispose(),this.fsQuad.dispose()}};window.__stashBooted=!0;var H0=n=>document.querySelector(n),Gn=(n,e)=>{let t={type:n,...e||{}};try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(t))}catch{}try{typeof window.onStashEvent=="function"&&window.onStashEvent(t)}catch{}},yf=(n,e)=>Gn("track",{name:n,props:e||{}}),Lt=(n,e,t)=>Math.max(e,Math.min(t,n)),qt=(n,e,t)=>n+(e-n)*t,Pt=(n,e,t,i)=>qt(n,e,1-Math.exp(-t*i)),fe=(n,e)=>n+Math.random()*(e-n),bc=n=>n[Math.floor(Math.random()*n.length)],Zi=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,Ic=[{id:"cloud",name:"Cloud",shell:"#eef2f7",shade:"#c3ccd9",price:0},{id:"mint",name:"Mint",shell:"#c6f6dd",shade:"#7fd6ad",price:0},{id:"peach",name:"Peach",shell:"#fed7aa",shade:"#f0a46a",price:0},{id:"blush",name:"Blush",shell:"#fbcfe8",shade:"#e79cc4",price:0},{id:"lilac",name:"Lilac",shell:"#ddd6fe",shade:"#a99bf0",price:0},{id:"sky",name:"Sky",shell:"#bae6fd",shade:"#7cc4ec",price:0},{id:"lemon",name:"Lemon",shell:"#fef08a",shade:"#dcc548",price:0},{id:"coral",name:"Coral",shell:"#fecaca",shade:"#ee8f8f",price:0},{id:"graphite",name:"Graphite",shell:"#64748b",shade:"#3f4b5e",price:120},{id:"cherry",name:"Cherry",shell:"#fb7185",shade:"#be123c",price:150},{id:"ocean",name:"Ocean",shell:"#60a5fa",shade:"#1d4ed8",price:150},{id:"gold",name:"Gold",shell:"#fcd34d",shade:"#c08a0c",price:250,metal:!0},{id:"black",name:"Black",shell:"#23272f",shade:"#121419",price:150,gloss:!0}],Po=[{id:"green",name:"Green",hex:"#34d399",price:0},{id:"blue",name:"Blue",hex:"#60a5fa",price:0},{id:"pink",name:"Pink",hex:"#f472b6",price:0},{id:"white",name:"White",hex:"#f1f5f9",price:0},{id:"teal",name:"Teal",hex:"#2dd4bf",price:60},{id:"cyan",name:"Cyan",hex:"#22d3ee",price:60},{id:"purple",name:"Purple",hex:"#a78bfa",price:60},{id:"lime",name:"Lime",hex:"#a3e635",price:60}],_f=[{id:"dots",name:"Dots",price:0},{id:"big",name:"Big eyes",price:0},{id:"cat",name:"Cat",price:0},{id:"sunny",name:"Sunny",price:0},{id:"robot",name:"Robot",price:0},{id:"calm",name:"Calm",price:0},{id:"wink",name:"Wink",price:80},{id:"smirk",name:"Smirk",price:80},{id:"tongue",name:"Cheeky",price:80},{id:"kawaii",name:"Squee",price:90},{id:"shy",name:"Shy",price:90},{id:"heart",name:"Heart eyes",price:100},{id:"star",name:"Star eyes",price:100},{id:"sparkle",name:"Sparkle",price:120},{id:"pixel",name:"Pixel",price:120},{id:"money",name:"Money eyes",price:150},{id:"matrix",name:"Glitch code",price:1e5,founder:!0}],Wc=[["hat","Hats"],["top","Tops"],["neck","Neck"],["hand","Hand"],["back","Back"],["bag","Bags"],["glasses","Glasses"],["watch","Watches"]],Xc={hat:[{id:"bow",name:"Bow",price:60},{id:"beanie",name:"Beanie",price:80},{id:"cap",name:"Cap",price:100},{id:"bucket",name:"Bucket hat",price:120},{id:"headphones",name:"Headphones",price:150},{id:"crown",name:"Crown",price:600},{id:"party",name:"Party hat",price:70},{id:"beret",name:"Beret",price:90},{id:"chef",name:"Chef hat",price:110},{id:"tophat",name:"Top hat",price:140},{id:"flowercrown",name:"Flower crown",price:160},{id:"foundercap",name:"Founder cap",price:1e5,founder:!0}],top:[{id:"tee",name:"Coin tee",price:60},{id:"stripes",name:"Stripes",price:90},{id:"hawaiian",name:"Hawaiian",price:120},{id:"hoodie",name:"Hoodie",price:150},{id:"varsity",name:"Varsity",price:200},{id:"suit",name:"Suit",price:250},{id:"tiedye",name:"Tie-dye",price:110},{id:"football",name:"Football shirt",price:140},{id:"denim",name:"Denim jacket",price:180},{id:"puffer",name:"Puffer jacket",price:220},{id:"founderjacket",name:"Founder jacket",price:1e5,founder:!0}],neck:[{id:"bowtie",name:"Bow tie",price:50},{id:"scarf",name:"Scarf",price:100},{id:"chain",name:"Gold chain",price:180},{id:"chain67",name:"67 chain",price:67},{id:"bandana",name:"Bandana",price:70},{id:"medal",name:"Gold medal",price:120},{id:"pearls",name:"Pearls",price:160}],hand:[{id:"matcha",name:"Iced matcha",price:90},{id:"boba",name:"Boba tea",price:90},{id:"coin",name:"Gold coin",price:50},{id:"balloon",name:"Balloon",price:70},{id:"receipt",name:"Receipt",price:40},{id:"icecream",name:"Ice cream",price:60},{id:"coffee",name:"Coffee",price:80},{id:"piggy",name:"Piggy bank",price:100},{id:"phone",name:"Phone",price:130}],back:[{id:"backpack",name:"Backpack",price:150},{id:"cape",name:"Cape",price:300},{id:"wings",name:"Wings",price:350},{id:"jetpack",name:"Jetpack",price:400},{id:"skateboard",name:"Skateboard",price:220},{id:"guitar",name:"Guitar",price:280}],bag:[{id:"bumbag",name:"Bum bag",price:90},{id:"crossbody",name:"Crossbody",price:120},{id:"moneysack",name:"Money sack",price:200},{id:"tote",name:"Tote bag",price:100}],glasses:[{id:"round",name:"Round specs",price:90},{id:"star",name:"Star specs",price:120},{id:"shades",name:"Shades",price:150},{id:"visor",name:"Cyber visor",price:200},{id:"hearts",name:"Heart specs",price:110},{id:"goggles",name:"Ski goggles",price:170},{id:"foundershades",name:"Founder shades",price:1e5,founder:!0}],watch:[{id:"sport",name:"Sport",price:80},{id:"classic",name:"Classic",price:120},{id:"smart",name:"Smart",price:150},{id:"diamond",name:"Diamond",price:500},{id:"beads",name:"Bead bracelet",price:60},{id:"fitband",name:"Fitness band",price:160}]},V0=new Set(["hat","glasses"]),G0=new Set(["beanie","cap","foundercap","bucket","headphones","tophat","beret","chef"]),Mc=["baby","kid","teen","grown"],wb=["ok","low","glitch","critical","dead"];var W0={baby:.84,kid:.88,teen:.96,grown:1.04},xa={shell:"#a8b0bc",shade:"#7c8594"},vf={hat:null,top:null,neck:null,hand:null,back:null,bag:null,glasses:null,watch:null},Tb={colour:"cloud",led:"green",face:"dots",wear:{...vf}},G={...Tb,wear:{...vf},stage:"baby",life:"ok",mood:"happy"},kt=()=>Mc.includes(G.stage)?G.stage:"baby";var i0=()=>["low","glitch","critical"].includes(G.life),Io=()=>(Po.find(n=>n.id===G.led)||Po[0]).hex,xf=()=>Ic.find(n=>n.id===G.colour)||Ic[0],Vn=H0("#c"),bf=H0("#stage"),Rn;try{Rn=new ra({canvas:Vn,antialias:!0,alpha:!0,powerPreference:"high-performance"})}catch(n){throw Gn("error",{reason:"no_webgl"}),n}Rn.setPixelRatio(Math.min(window.devicePixelRatio||1,2));Rn.toneMapping=ma;Rn.toneMappingExposure=.86;Rn.shadowMap.enabled=!0;Rn.shadowMap.type=Fu;var Tt=new ro,Ab=new so(Rn);Tt.environment=Ab.fromScene(new uc,.04).texture;var s0=(n,e,t)=>{let i=document.createElement("canvas");i.width=64,i.height=256;let s=i.getContext("2d"),r=s.createRadialGradient(32,100,0,32,110,190);r.addColorStop(0,n),r.addColorStop(.48,e),r.addColorStop(1,t),s.fillStyle=r,s.fillRect(0,0,64,256);let o=new cr(i);return o.colorSpace=Jt,o},cf={live:s0("#2a3f66","#182644","#0f182b"),dead:s0("#323b4b","#1e2430","#10141b")};Tt.background=cf.live;var cn=new Sn(34,1,.1,60);cn.position.set(.9,1.3,5);var ni=null,Qn=null,r0=null,Rb=new tn({color:0}),Cb=new oo({color:0}),ju=new Map,Pb=n=>{let e=n.material;return!e||Array.isArray(e)?!1:e===Kc||n.userData.glow?!0:!!(e.emissive&&(e.emissiveIntensity||0)*Math.max(e.emissive.r,e.emissive.g,e.emissive.b)>.9)};try{let n=()=>new dn(1,1,{type:Zn,samples:4});Qn=new _a(Rn,n()),Qn.renderToScreen=!1,Qn.addPass(new va(Tt,cn)),r0=new po(new j(256,256),.55,.3,.32),Qn.addPass(r0);let e=new fo(new nn({uniforms:{baseTexture:{value:null},bloomTexture:{value:Qn.renderTarget2.texture}},vertexShader:"varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:"uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }"}),"baseTexture");e.needsSwap=!0,ni=new _a(Rn,n()),ni.addPass(new va(Tt,cn)),ni.addPass(e),ni.addPass(new pc)}catch{ni=null,Qn=null}var gr={frames:0,time:0,checked:!1},Lc=()=>{if(!ni||!Qn){Rn.render(Tt,cn);return}let n=Tt.background;Tt.background=null,Tt.traverse(e=>{(e.isMesh&&!Pb(e)||e.isLine)&&(ju.set(e,e.material),e.material=e.isLine?Cb:Rb)}),Qn.render(),ju.forEach((e,t)=>{t.material=e}),ju.clear(),Tt.background=n,ni.render()},Yt=new hc(cn,Vn);Yt.enableDamping=!0;Yt.dampingFactor=.08;Yt.enablePan=!1;Yt.rotateSpeed=.75;Yt.zoomSpeed=.8;Yt.minPolarAngle=.28;Yt.maxPolarAngle=Math.PI*.54;Yt.target.set(0,.9,0);var hf=new ec(14543103,1712952,.85);Tt.add(hf);var fs=new co(16774890,2.3);fs.position.set(2.4,4.2,3.2);fs.castShadow=!0;fs.shadow.mapSize.set(2048,2048);Object.assign(fs.shadow.camera,{left:-2.2,right:2.2,top:3.2,bottom:-1.2,near:.5,far:14});fs.shadow.bias=-4e-4;fs.shadow.normalBias=.025;Tt.add(fs);var Pa=new co(8246268,1.7);Pa.position.set(-3,2.6,-3.2);Tt.add(Pa);var X0=new co(12891645,.5);X0.position.set(-3,1.2,2.5);Tt.add(X0);function tt(n,e,t,i={}){let s=document.createElement("canvas");s.width=n,s.height=e;let r=s.getContext("2d");t(r,n,e);let o=new cr(s);return o.colorSpace=i.linear?Fn:Jt,o.anisotropy=4,i.repeat&&(o.wrapS=o.wrapT=ea,o.repeat.set(i.repeat[0],i.repeat[1])),o}function qc(n){return(e,t,i)=>{let s=e.createRadialGradient(t/2,i/2,0,t/2,i/2,t/2);n.forEach(([r,o])=>s.addColorStop(r,o)),e.fillStyle=s,e.fillRect(0,0,t,i)}}var Ib=new tn({map:tt(256,256,qc([[0,"rgba(148,170,210,0.20)"],[.55,"rgba(120,140,180,0.08)"],[1,"rgba(0,0,0,0)"]])),transparent:!0,depthWrite:!1}),q0=new it(new Hi(2.6,64),Ib);q0.rotation.x=-Math.PI/2;Tt.add(q0);var Y0=new tn({color:3462041,transparent:!0,opacity:.16,depthWrite:!1}),Mf=new it(new $l(1.62,1.645,96),Y0);Mf.rotation.x=-Math.PI/2;Mf.position.y=.003;Tt.add(Mf);var Yc=new it(new Tn(7,7),new jl({opacity:.3}));Yc.rotation.x=-Math.PI/2;Yc.position.y=.002;Yc.receiveShadow=!0;Tt.add(Yc);var Zc=new it(new Tn(1.7,1.7),new tn({map:tt(128,128,qc([[0,"rgba(2,6,14,0.75)"],[.5,"rgba(2,6,14,0.3)"],[1,"rgba(2,6,14,0)"]])),transparent:!0,depthWrite:!1}));Zc.rotation.x=-Math.PI/2;Zc.position.y=.004;Tt.add(Zc);var Us=(n,e={})=>new Be({color:n,roughness:.42,metalness:0,clearcoat:.6,clearcoatRoughness:.28,...e}),De={shell:Us("#eef2f7",{sheen:.4,sheenColor:new ge("#ffffff"),sheenRoughness:.6}),shade:Us("#c3ccd9",{roughness:.5}),sleeve:Us("#eef2f7"),fore:Us("#eef2f7"),leg:Us("#c3ccd9",{roughness:.5}),dark:Us("#0b1220",{roughness:.25,clearcoat:1}),led:new fi({color:0,emissive:new ge("#34d399"),emissiveIntensity:2.4,roughness:.3}),gold:new Be({color:"#f5c542",metalness:1,roughness:.2,clearcoat:.5}),silver:new Be({color:"#eef2f7",metalness:1,roughness:.14,clearcoat:.6}),glass:new Be({color:"#ffffff",roughness:.05,metalness:0,transparent:!0,opacity:.28,clearcoat:1,side:vt,depthWrite:!1})},Qu=new Map,ee=(n,e)=>{let t=n+JSON.stringify(e||{});return Qu.has(t)||Qu.set(t,Us(n,e)),Qu.get(t)},Lb=(n,e=2)=>new fi({color:0,emissive:new ge(n),emissiveIntensity:e});function O(n,e,t,i){let s=new it(n,e);return s.castShadow=!0,s.receiveShadow=!0,i&&(s.userData.part=i),t&&t.add(s),s}var se=(n,e=0,t=0,i=0)=>{let s=new Es;return s.position.set(e,t,i),n&&n.add(s),s};function ei(n,e,t,i){let s=n[0]-e,r=n[1]-e,o=n[2]-e,a=Math.max(Math.abs(t)-s,0),l=Math.max(Math.abs(i)-r,0),c=a*a+l*l;return c>=e*e?o:o+Math.sqrt(e*e-c)}function zs(n,e,t,i,s,r,o,a=44,l=30){let c=new Tn(n,e,a,l),h=c.attributes.position;for(let u=0;u<h.count;u++){let f=h.getX(u)+t,d=h.getY(u)+i;h.setXYZ(u,f,d,ei(s,r,f,d)+o)}return c.computeVertexNormals(),c}var _i=[.64,.54,.5],Hn=.4,Ua=[.56,.54,.49],Lo=.48,It=[.4,.3,.31],zt=.24,jt=.48,Do=.3,Jc=512,Z0=348,Xa=document.createElement("canvas");Xa.width=Jc;Xa.height=Z0;var Db=Xa.getContext("2d"),Na=new cr(Xa);Na.colorSpace=Jt;Na.anisotropy=8;var Kc=new Be({color:16777215,map:Na,emissive:16777215,emissiveMap:Na,emissiveIntensity:1.3,roughness:.16,metalness:0,clearcoat:1,clearcoatRoughness:.05,alphaTest:.5});function mn(n,e,t,i,s,r){n.beginPath(),n.moveTo(e+r,t),n.arcTo(e+i,t,e+i,t+s,r),n.arcTo(e+i,t+s,e,t+s,r),n.arcTo(e,t+s,e,t,r),n.arcTo(e,t,e+i,t,r),n.closePath()}function qa(n,e,t,i){let s=e/Jc;n.save(),n.setTransform(1,0,0,1,0,0),n.clearRect(0,0,e,t),mn(n,0,0,e,t,t*.44),n.fillStyle=i.expr==="off"?"#070b13":"#0b1220",n.fill(),n.clip();let r=n.createRadialGradient(e*.38,t*.3,4,e*.5,t*.5,e*.62);if(r.addColorStop(0,"rgba(120,160,255,0.06)"),r.addColorStop(1,"rgba(0,0,0,0.3)"),n.fillStyle=r,n.fillRect(0,0,e,t),n.save(),i.crt){let b=Math.max(.015,1-i.crt*1.25),D=i.crt>.8?Math.max(.02,1-(i.crt-.8)*5):1;n.translate(e/2,t/2),n.scale(D,b),n.translate(-e/2,-t/2)}let o=i.col,a=i.glow??1;n.fillStyle=o,n.strokeStyle=o,n.lineCap="round",n.lineJoin="round",n.shadowColor=o,n.shadowBlur=26*s*a;let l=(i.lx||0)*24*s,c=(i.ly||0)*16*s,h=164*s+l,u=348*s+l,f=164*s+c,d=256*s+l,g=250*s+c,y=i.blink||0,p=(b,D,L)=>{n.save(),n.translate(b,D),n.scale(1,Math.max(.1,1-y)),L(),n.restore()},m=(b,D,L)=>{n.beginPath(),n.arc(b,D,L,0,Math.PI*2),n.fill()},x=(b,D,L,V=g)=>{n.lineWidth=L*s,n.beginPath(),n.moveTo(d-b*s,V),n.quadraticCurveTo(d,V+D*s,d+b*s,V),n.stroke()},_=(b,D)=>{n.beginPath(),n.moveTo(d-b*s,g-8*s),n.quadraticCurveTo(d,g+D*s,d+b*s,g-8*s),n.closePath(),n.fill()},M=(b,D,L,V)=>{n.lineWidth=V*s,n.beginPath(),n.arc(b,D+L*.45*s,L*s,Math.PI*1.12,Math.PI*1.88),n.stroke()},U=(b,D,L)=>{n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.92)",m(b*s,D*s,L*s),n.restore()},I=1+(i.chub||0)*.7,A=(b=.42)=>{n.save(),n.shadowBlur=0,n.fillStyle=`rgba(251,113,133,${Math.min(.85,b*(1+(i.chub||0)*.5))})`,n.beginPath(),n.ellipse(90*s+l*.5,240*s+c*.5,34*s*I,18*s*I,0,0,Math.PI*2),n.ellipse(422*s+l*.5,240*s+c*.5,34*s*I,18*s*I,0,0,Math.PI*2),n.fill(),n.restore()},F=b=>{n.save(),n.shadowBlur=0,n.strokeStyle=`rgba(226,232,240,${b})`,n.lineWidth=5*s,n.beginPath(),n.moveTo(430*s,0),n.lineTo(388*s,72*s),n.lineTo(428*s,124*s),n.lineTo(356*s,206*s),n.lineTo(386*s,300*s),n.moveTo(388*s,72*s),n.lineTo(318*s,60*s),n.moveTo(428*s,124*s),n.lineTo(500*s,150*s),n.moveTo(356*s,206*s),n.lineTo(300*s,236*s),n.stroke(),n.restore()};switch(i.expr){case"big":p(h,f,()=>{m(0,0,54*s),U(-16,-18,15)}),p(u,f,()=>{m(0,0,54*s),U(-16,-18,15)}),x(34,28,18,g+10*s),A();break;case"cat":p(h,f,()=>m(0,0,30*s)),p(u,f,()=>m(0,0,30*s)),n.beginPath(),n.moveTo(d-14*s,g-36*s),n.lineTo(d+14*s,g-36*s),n.lineTo(d,g-22*s),n.closePath(),n.fill(),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-52*s,g-4*s),n.quadraticCurveTo(d-26*s,g+32*s,d,g-6*s),n.quadraticCurveTo(d+26*s,g+32*s,d+52*s,g-4*s),n.stroke(),n.lineWidth=7*s,n.beginPath(),n.moveTo(34*s,206*s),n.lineTo(104*s,220*s),n.moveTo(34*s,250*s),n.lineTo(104*s,240*s),n.moveTo(478*s,206*s),n.lineTo(408*s,220*s),n.moveTo(478*s,250*s),n.lineTo(408*s,240*s),n.stroke(),A(.3);break;case"sunny":M(h,f,40,20),M(u,f,40,20),_(62,78),A(.5);break;case"wink":p(h,f,()=>m(0,0,36*s)),n.lineWidth=20*s,n.beginPath(),n.moveTo(u-36*s,f+6*s),n.quadraticCurveTo(u,f-30*s,u+36*s,f+6*s),n.stroke(),x(54,40,20),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+22*s,g+26*s,16*s,13*s,0,0,Math.PI),n.fill(),n.restore(),A();break;case"pixel":{let b=22*s,D=(L,V,T,N)=>n.fillRect(T+L*b-b/2,N+V*b-b/2,b*.9,b*.9);p(h,f,()=>{D(-.5,-.5,0,0),D(.5,-.5,0,0),D(-.5,.5,0,0),D(.5,.5,0,0)}),p(u,f,()=>{D(-.5,-.5,0,0),D(.5,-.5,0,0),D(-.5,.5,0,0),D(.5,.5,0,0)}),[[-3,0],[-2,1],[-1,1],[0,1],[1,1],[2,1],[3,0]].forEach(([L,V])=>D(L,V,d,g-6*s)),n.save(),n.shadowBlur=0,n.fillStyle="rgba(11,18,32,0.55)";for(let L=0;L<e;L+=8*s)n.fillRect(L,0,2*s,t);for(let L=0;L<t;L+=8*s)n.fillRect(0,L,e,2*s);n.restore();break}case"worried":p(h,f+18*s,()=>m(0,0,26*s)),p(u,f+18*s,()=>m(0,0,26*s)),n.lineWidth=15*s,n.beginPath(),n.moveTo(h-44*s,f-36*s),n.lineTo(h+30*s,f-14*s),n.moveTo(u+44*s,f-36*s),n.lineTo(u-30*s,f-14*s),n.stroke(),n.lineWidth=17*s,n.beginPath(),n.moveTo(d-60*s,g+20*s),n.quadraticCurveTo(d-30*s,g-6*s,d,g+12*s),n.quadraticCurveTo(d+30*s,g+30*s,d+60*s,g+6*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore();break;case"cheer":M(h,f,44,24),M(u,f,44,24),_(66,92),A(.55);break;case"squint":n.lineWidth=22*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-36*s,f+18*s),n.lineTo(b,f-16*s),n.lineTo(b+36*s,f+18*s),n.stroke()}),_(60,84),A(.6);break;case"sleepy":[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+4*s,34*s,0,Math.PI),n.closePath(),n.fill(),n.lineWidth=10*s,n.beginPath(),n.moveTo(b-42*s,f+2*s),n.lineTo(b+42*s,f+2*s),n.stroke()}),x(22,6,16,g+8*s);break;case"asleep":n.lineWidth=14*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-36*s,f+4*s),n.quadraticCurveTo(b,f+22*s,b+36*s,f+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+12*s,(12+10*(i.snore||0))*s,(8+20*(i.snore||0))*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+13*s,(6+7*(i.snore||0))*s,(3+14*(i.snore||0))*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.5);break;case"dizzy":n.lineWidth=11*s,[h,u].forEach((b,D)=>{n.beginPath();for(let L=0;L<Math.PI*4.2;L+=.2){let V=(4+L*6.5)*s,T=L*(D?-1:1)+i.t*6,N=b+Math.cos(T)*V,H=f+Math.sin(T)*V;L===0?n.moveTo(N,H):n.lineTo(N,H)}n.stroke()}),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-56*s,g+10*s);for(let b=1;b<=8;b++)n.lineTo(d-56*s+b*14*s,g+10*s+(b%2?-12:12)*s);n.stroke();break;case"glitch":{p(h,f,()=>m(0,0,34*s)),n.fillRect(u-40*s,f-6*s,80*s,24*s),n.lineWidth=15*s,n.beginPath(),n.moveTo(d-64*s,g+10*s);for(let D=1;D<=6;D++)n.lineTo(d-64*s+D*21.3*s,g+10*s+(D%2?-22:0)*s);n.stroke(),n.shadowBlur=0,n.globalAlpha=.3,n.fillRect(0,70*s,e,16*s),n.fillRect(70*s,284*s,e*.6,10*s),n.globalAlpha=1;let b=3+Math.floor(Math.random()*4);for(let D=0;D<b;D++){let L=Math.random()*t,V=(6+Math.random()*34)*s,T=(Math.random()-.5)*80*s;n.drawImage((Xa===n.canvas,n.canvas),0,L,e,V,T,L,e,V)}for(let D=0;D<6;D++)n.globalAlpha=.22,n.fillRect(Math.random()*e,Math.random()*t,fe(8,60)*s,fe(4,14)*s);n.globalAlpha=1;break}case"critical":n.lineWidth=20*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-30*s,f-30*s),n.lineTo(b+30*s,f+30*s),n.moveTo(b+30*s,f-30*s),n.lineTo(b-30*s,f+30*s),n.stroke()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-56*s,g+26*s),n.quadraticCurveTo(d,g-28*s,d+56*s,g+26*s),n.stroke(),F(.85);break;case"off":n.shadowBlur=0,n.strokeStyle="#2b3646",n.lineWidth=14*s,n.beginPath(),n.arc(256*s,176*s,46*s,-Math.PI/2+.65,-Math.PI/2-.65+Math.PI*2),n.stroke(),n.beginPath(),n.moveTo(256*s,112*s),n.lineTo(256*s,172*s),n.stroke(),F(.55);break;case"boot":{n.font=`700 ${78*s}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("STASH",e/2,t*.42),n.lineWidth=6*s,mn(n,e*.25,t*.62,e*.5,24*s,12*s),n.stroke(),mn(n,e*.25+6*s,t*.62+6*s,Math.max(1,(e*.5-12*s)*Lt(i.progress,0,1)),12*s,6*s),n.fill();break}case"charge":{let b=e*.3,D=t*.28,L=e*.36,V=t*.44;n.lineWidth=14*s,mn(n,b,D,L,V,22*s),n.stroke(),n.fillRect(b+L+8*s,D+V*.32,18*s,V*.36),mn(n,b+18*s,D+18*s,Math.max(1,(L-36*s)*Lt(i.progress,0,1)),V-36*s,10*s),n.fill(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.moveTo(e*.5+6*s,D+26*s),n.lineTo(e*.45,t*.52),n.lineTo(e*.5,t*.52),n.lineTo(e*.48,D+V-26*s),n.lineTo(e*.56,t*.46),n.lineTo(e*.51,t*.46),n.closePath(),n.fill();break}case"robot":p(h,f,()=>{mn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),p(u,f,()=>{mn(n,-36*s,-26*s,72*s,52*s,12*s),n.fill()}),mn(n,d-64*s,g-6*s,128*s,20*s,8*s),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",[-22,0,22].forEach(b=>n.fillRect(d+(b-3)*s,g-8*s,6*s,24*s)),n.restore();break;case"calm":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f-14*s,36*s,Math.PI*.15,Math.PI*.85),n.stroke()}),x(36,22,16,g+4*s),A(.38);break;case"smirk":p(h,f+6*s,()=>m(0,0,32*s)),p(u,f+6*s,()=>m(0,0,32*s)),n.lineWidth=13*s,n.beginPath(),n.moveTo(u-40*s,f-48*s),n.quadraticCurveTo(u,f-74*s,u+42*s,f-52*s),n.stroke(),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-52*s,g+14*s),n.quadraticCurveTo(d+10*s,g+30*s,d+58*s,g-14*s),n.stroke(),A(.3);break;case"tongue":p(h,f,()=>m(0,0,32*s)),n.lineWidth=18*s,n.beginPath(),n.moveTo(u-34*s,f-18*s),n.lineTo(u+30*s,f),n.lineTo(u-34*s,f+18*s),n.stroke(),_(58,62),n.save(),n.shadowBlur=0,n.fillStyle="#fb7185",n.beginPath(),n.ellipse(d+14*s,g+30*s,24*s,26*s,0,0,Math.PI*2),n.fill(),n.strokeStyle="#be123c",n.lineWidth=4*s,n.beginPath(),n.moveTo(d+14*s,g+14*s),n.lineTo(d+14*s,g+38*s),n.stroke(),n.restore(),A(.45);break;case"kawaii":n.lineWidth=20*s,n.beginPath(),n.moveTo(h-32*s,f-30*s),n.lineTo(h+26*s,f),n.lineTo(h-32*s,f+30*s),n.stroke(),n.beginPath(),n.moveTo(u+32*s,f-30*s),n.lineTo(u-26*s,f),n.lineTo(u+32*s,f+30*s),n.stroke(),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-40*s,g),n.quadraticCurveTo(d-20*s,g+30*s,d,g+2*s),n.quadraticCurveTo(d+20*s,g+30*s,d+40*s,g),n.stroke(),A(.7);break;case"shy":p(h-10*s,f+20*s,()=>m(0,0,31*s)),p(u-10*s,f+20*s,()=>m(0,0,31*s)),n.lineWidth=12*s,n.beginPath(),n.moveTo(d-30*s,g+14*s),n.quadraticCurveTo(d-15*s,g+4*s,d,g+14*s),n.quadraticCurveTo(d+15*s,g+24*s,d+30*s,g+14*s),n.stroke(),A(.8),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(251,113,133,0.9)",n.lineWidth=5*s,[70,92,114,398,420,442].forEach(b=>{n.beginPath(),n.moveTo(b*s+l*.5,228*s+c*.5),n.lineTo((b-10)*s+l*.5,252*s+c*.5),n.stroke()}),n.restore();break;case"heart":{let b=(L,V,T)=>{n.beginPath(),n.moveTo(L,V+T*.9),n.bezierCurveTo(L-T*1.6,V-T*.1,L-T*.9,V-T*1.3,L,V-T*.45),n.bezierCurveTo(L+T*.9,V-T*1.3,L+T*1.6,V-T*.1,L,V+T*.9),n.fill()};n.save(),n.fillStyle="#fb7185",n.shadowColor="#fb7185";let D=1+Math.sin((i.t||0)*7)*.06;p(h,f,()=>b(0,0,44*s*D)),p(u,f,()=>b(0,0,44*s*D)),n.restore(),_(54,70);break}case"star":{let b=(L,V,T,N)=>{n.beginPath();for(let H=0;H<10;H++){let q=H/10*Math.PI*2-Math.PI/2,Q=H%2?N:T;n.lineTo(L+Math.cos(q)*Q,V+Math.sin(q)*Q)}n.closePath(),n.fill()};n.save(),n.fillStyle="#fde047",n.shadowColor="#fde047";let D=Math.sin((i.t||0)*3)*.12;[h,u].forEach(L=>p(L,f,()=>{n.rotate(D),b(0,0,52*s,22*s)})),n.restore(),_(60,80),A(.4);break}case"sparkle":p(h,f,()=>{m(0,0,56*s),U(-18,-20,17),U(16,18,8)}),p(u,f,()=>{m(0,0,56*s),U(-18,-20,17),U(16,18,8)}),n.lineWidth=14*s,n.beginPath(),n.arc(d,g+8*s,16*s,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(255,255,255,0.9)",[[70,80,12],[450,70,10],[440,270,8]].forEach(([b,D,L])=>{let V=.6+.4*Math.abs(Math.sin((i.t||0)*4+b));n.beginPath(),n.moveTo(b*s,(D-L*1.8*V)*s),n.lineTo((b+L*.4)*s,D*s),n.lineTo(b*s,(D+L*1.8*V)*s),n.lineTo((b-L*.4)*s,D*s),n.closePath(),n.fill(),n.beginPath(),n.moveTo((b-L*1.8*V)*s,D*s),n.lineTo(b*s,(D+L*.4)*s),n.lineTo((b+L*1.8*V)*s,D*s),n.lineTo(b*s,(D-L*.4)*s),n.closePath(),n.fill()}),n.restore(),A(.5);break;case"money":n.save(),n.fillStyle="#fbbf24",n.shadowColor="#fbbf24",n.font=`800 ${128*s}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",[h,u].forEach(b=>p(b,f+6*s,()=>n.fillText("\xA3",0,0))),n.restore(),_(70,86),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.fillRect(d-64*s,g-8*s,128*s,10*s),n.restore();break;case"sip":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f-10*s,34*s,Math.PI*.18,Math.PI*.82),n.stroke()}),n.beginPath(),n.ellipse(d-20*s,g+6*s,15*s,12*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d-20*s,g+6*s,6*s,5*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.6);break;case"content":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),x(40,26,16,g+4*s),A(.7);break;case"yawn":n.lineWidth=14*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-36*s,f+4*s),n.quadraticCurveTo(b,f+18*s,b+36*s,f+4*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,30*s,40*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,19*s,28*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"surprised":p(h,f-6*s,()=>{m(0,0,40*s),U(-12,-14,11)}),p(u,f-6*s,()=>{m(0,0,40*s),U(-12,-14,11)}),n.lineWidth=14*s,n.beginPath(),n.ellipse(d,g+12*s,20*s,26*s,0,0,Math.PI*2),n.stroke();break;case"angry":n.lineWidth=17*s,n.beginPath(),n.moveTo(h-46*s,f-44*s),n.lineTo(h+36*s,f-12*s),n.moveTo(u+46*s,f-44*s),n.lineTo(u-36*s,f-12*s),n.stroke(),[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+8*s,30*s,0,Math.PI),n.closePath(),n.fill()}),n.lineWidth=18*s,n.beginPath(),n.moveTo(d-50*s,g+26*s),n.quadraticCurveTo(d,g-18*s,d+50*s,g+26*s),n.stroke();break;case"pant":n.lineWidth=16*s,[h,u].forEach((b,D)=>{let L=D?-1:1;n.beginPath(),n.moveTo(b-30*s*L,f-16*s),n.lineTo(b+18*s*L,f+4*s),n.lineTo(b-30*s*L,f+22*s),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,26*s,22*s+Math.sin((i.t||0)*12)*6*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,15*s,12*s+Math.sin((i.t||0)*12)*4*s,0,0,Math.PI*2),n.fill(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(452*s,56*s),n.quadraticCurveTo(474*s,92*s,452*s,100*s),n.quadraticCurveTo(430*s,92*s,452*s,56*s),n.fill(),n.restore(),A(.7);break;case"stuffed":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+18*s,34*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.lineWidth=12*s,n.beginPath(),n.ellipse(d,g+8*s,13*s,15*s,0,0,Math.PI*2),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.75)",n.beginPath(),n.ellipse(96*s,236*s,48*s,30*s,0,0,Math.PI*2),n.ellipse(416*s,236*s,48*s,30*s,0,0,Math.PI*2),n.fill(),n.restore();break;case"buzzed":{let b=Math.sin((i.t||0)*61)*4*s,D=Math.cos((i.t||0)*53)*3*s;[h,u].forEach(L=>{n.lineWidth=12*s,n.beginPath(),n.arc(L+b,f+D,46*s,0,Math.PI*2),n.stroke(),m(L+b*2,f+D*2,13*s)}),n.lineWidth=12*s,n.beginPath();for(let L=0;L<=8;L++){let V=d-56*s+L*14*s,T=g+8*s+(L%2?-9:9)*s;L?n.lineTo(V,T):n.moveTo(V,T)}n.stroke();break}case"matrix":{let b=i.t||0,D=(pe,Z)=>{let ie=Math.sin(pe*127.1+Z*311.7)*43758.5453;return ie-Math.floor(ie)};n.save(),n.shadowBlur=0,n.font=`700 ${20*s}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', monospace`,n.textAlign="center",n.textBaseline="middle";let L=22*s,V=Math.ceil(e/L),T=Math.ceil(t/L)+1,N=Math.floor(b*9);for(let pe=0;pe<V;pe++){let Z=5+D(pe,1)*7,ie=5+Math.floor(D(pe,2)*8),Ee=(b*Z+D(pe,3)*40)%(T+ie);for(let Re=0;Re<ie;Re++){let Ae=Math.floor(Ee)-Re;Ae<0||Ae>=T||(n.globalAlpha=Re===0?.7:.42*(1-Re/ie),n.fillStyle=Re===0?"#bbf7d0":"#16a34a",n.save(),n.translate(pe*L+L/2,Ae*L),n.scale(-1,1),n.fillText(Mo[Math.floor(D(pe*31+Ae,N+(Re?0:7))*Mo.length)],0,0),n.restore())}}n.restore(),n.globalAlpha=1;let H=Math.floor(b*6),q=D(H,9)<.45,Q=D(H,10)<.12,$=q?(D(H,11)-.5)*(Q?120:44)*s:0,re=q?(D(H,12)-.5)*(Q?60:22)*s:0,ae=(pe,Z,ie)=>{n.save(),n.translate(pe,Z),n.fillStyle=ie,n.strokeStyle=ie;let Ee=D(H,13)<.2;[h,u].forEach(Re=>p(Re,f,()=>{Ee?n.fillRect(-32*s,-32*s,64*s,64*s):m(0,0,36*s)})),x(52,42,20),n.restore()};if(q&&(n.save(),n.globalCompositeOperation="lighter",n.shadowBlur=0,ae($-9*s,re,"rgba(248,113,113,0.75)"),ae($+9*s,re,"rgba(34,211,238,0.75)"),n.restore()),ae($,re,o),q){let pe=2+Math.floor(D(H,14)*3);for(let Z=0;Z<pe;Z++){let ie=D(H,20+Z)*t,Ee=(8+D(H,30+Z)*30)*s,Re=(D(H,40+Z)-.5)*90*s;n.drawImage(n.canvas,0,ie,e,Ee,Re,ie,e,Ee)}}break}case"strain":{let b=1+Math.sin((i.t||0)*30)*.04;n.lineWidth=21*s,[h,u].forEach((D,L)=>{let V=L?-1:1;n.beginPath(),n.moveTo(D-38*s*V,f-26*s*b),n.lineTo(D+20*s*V,f+2*s),n.lineTo(D-38*s*V,f+28*s*b),n.stroke()}),n.lineWidth=12*s,mn(n,d-62*s,g-14*s,124*s,50*s,18*s),n.stroke(),n.save(),n.shadowBlur=0,n.globalAlpha=.9,mn(n,d-56*s,g-8*s,112*s,38*s,14*s),n.fill(),n.globalAlpha=1,n.fillStyle="#0b1220",n.fillRect(d-56*s,g+9*s,112*s,4*s),[-28,0,28].forEach(D=>n.fillRect(d+(D-2)*s,g-8*s,4*s,38*s)),n.restore(),A(.85),n.save(),n.shadowBlur=0,n.strokeStyle="rgba(248,113,113,0.9)",n.lineWidth=7*s,[[60,70,-1],[452,70,1]].forEach(([D,L,V])=>{for(let T=0;T<3;T++)n.beginPath(),n.moveTo((D+V*T*4)*s,(L+T*22)*s),n.lineTo((D+V*(26+T*4))*s,(L+T*22-8)*s),n.stroke()}),n.restore();break}case"puff":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.moveTo(b-40*s,f+4*s),n.quadraticCurveTo(b,f-18*s,b+40*s,f+4*s),n.stroke()}),n.lineWidth=14*s,n.beginPath(),n.moveTo(d-22*s,g+10*s),n.lineTo(d+22*s,g+10*s),n.stroke(),n.save(),n.shadowBlur=0,n.fillStyle="rgba(251,113,133,0.8)",n.beginPath(),n.ellipse(104*s,236*s,56*s,40*s,0,0,Math.PI*2),n.ellipse(408*s,236*s,56*s,40*s,0,0,Math.PI*2),n.fill(),n.strokeStyle=o,n.lineWidth=8*s,n.beginPath(),n.arc(104*s,236*s,56*s,Math.PI*.75,Math.PI*1.25),n.stroke(),n.beginPath(),n.arc(408*s,236*s,56*s,-Math.PI*.25,Math.PI*.25),n.stroke(),n.restore();break;case"focus":[h,u].forEach((b,D)=>{let L=D?-1:1;n.save(),n.beginPath(),n.moveTo(b-50*s,f-12*s-L*10*s),n.lineTo(b+50*s,f-12*s+L*10*s),n.lineTo(b+50*s,f+60*s),n.lineTo(b-50*s,f+60*s),n.closePath(),n.clip(),p(b,f+6*s,()=>m(0,0,34*s)),n.restore(),n.lineWidth=15*s,n.beginPath(),n.moveTo(b-46*s,f-22*s-L*12*s),n.lineTo(b+40*s,f-22*s+L*12*s),n.stroke()}),n.lineWidth=16*s,n.beginPath(),n.moveTo(d-34*s,g+14*s),n.quadraticCurveTo(d,g+6*s,d+34*s,g+14*s),n.stroke(),A(.5);break;case"phew":n.lineWidth=18*s,[h,u].forEach(b=>{n.beginPath(),n.arc(b,f+18*s,36*s,Math.PI*1.15,Math.PI*1.85),n.stroke()}),n.beginPath(),n.ellipse(d,g+14*s,22*s,26*s,0,0,Math.PI*2),n.fill(),n.save(),n.shadowBlur=0,n.fillStyle="#0b1220",n.beginPath(),n.ellipse(d,g+16*s,12*s,16*s,0,0,Math.PI*2),n.fill(),n.restore(),A(.75);break;default:p(h,f,()=>m(0,0,36*s)),p(u,f,()=>m(0,0,36*s)),x(52,42,20),A()}if(n.restore(),i.tired&&lM(n,e,i),i.sweat>.05&&i.expr!=="off"){n.save(),n.shadowBlur=0;let b=Math.min(4,1+Math.floor(i.sweat*4));for(let D=0;D<b;D++){let L=D%2?1:-1,V=.32+.11*D,T=((i.t||0)*V+D*.37)%1,N=(256+L*(196+(D>>1)*26))*s,H=(28+T*250)*s,q=(9+3*i.sweat)*s,Q=Math.min(1,1.6-T*1.6)*Math.min(1,i.sweat*3);n.globalAlpha=Q,n.strokeStyle="rgba(186,230,253,0.35)",n.lineWidth=4*s,n.beginPath(),n.moveTo(N,H-q*4),n.lineTo(N,H-q),n.stroke(),n.fillStyle="#7dd3fc",n.beginPath(),n.moveTo(N,H-q*1.9),n.quadraticCurveTo(N+q*1.1,H-q*.2,N,H+q),n.quadraticCurveTo(N-q*1.1,H-q*.2,N,H-q*1.9),n.fill(),n.fillStyle="rgba(255,255,255,0.9)",n.beginPath(),n.arc(N-q*.3,H-q*.1,q*.28,0,7),n.fill()}n.restore()}i.crt&&(n.save(),n.globalAlpha=Math.min(1,i.crt*2)*(1-Math.max(0,i.crt-.85)*6),n.fillStyle="#e2e8f0",n.fillRect(e*.1,t/2-2*s,e*.8*(i.crt>.8?Math.max(0,1-(i.crt-.8)*5):1),4*s),n.restore()),n.shadowBlur=0;let S=n.createLinearGradient(0,0,e*.55,t*.7);S.addColorStop(0,"rgba(255,255,255,0.07)"),S.addColorStop(.5,"rgba(255,255,255,0)"),n.fillStyle=S,n.fillRect(0,0,e,t),n.fillStyle="rgba(255,255,255,0.022)";for(let b=0;b<t;b+=6*s)n.fillRect(0,b,e,2*s);n.restore()}var _t=se(Tt),_n=se(_t),Ri=.26,Ef=se(_n,0,Ri,0),Hs=[-1,1].map(n=>{let e=se(Ef,n*.14,-Ri,0);O(new ss(.1,.14,6,18),De.leg,e,"leg").position.y=.2;let t=O(new Ke(.12,32,20),De.leg,e,"leg");t.position.set(0,.065,.03),t.scale.set(1,.62,1.25);let i=O(new ke(.112,.118,.026,32),ee("#334155",{roughness:.85,clearcoat:0}),e,"leg");return i.position.set(0,.016,.03),i.scale.z=1.25,e}),J0=se(_n);[-1,1].forEach(n=>{let e=O(new Ke(1,24,16),De.shade,J0,"leg");e.position.set(n*.2,.07,.08),e.scale.set(.16,.085,.19)});var mt=se(_n),Ci=O(new He(.8,.6,.62,5,zt),De.shell,mt,"body");Ci.position.y=jt;var K0=O(new He(.805,.2,.625,4,.09),De.shade,mt,"body");K0.position.y=.26;K0.scale.set(1,1,1);var Sf=O(new He(.26,.055,.06,2,.025),De.dark,mt,"slot");Sf.position.set(0,.63,ei(It,zt,0,.63-jt)-.018);var $c=O(new Ke(.07,24,16),De.led,mt,"body");$c.position.set(0,.44,.305);$c.scale.z=.45;var rt=O(new He(.8,.6,.62,6,zt),De.sleeve,mt,"body");rt.position.y=jt;rt.scale.set(1.045,1.035,1.06);rt.visible=!1;var Ia=new Yn(new v(0,1,0),-Do);Rn.localClippingEnabled=!0;var ef=(()=>{let n=Math.abs(Do-jt)-(It[1]-zt),e=Math.sqrt(zt*zt-n*n),t=(It[0]-zt+e)*1.05,i=(It[2]-zt+e)*1.066,s=e*1.05,r=new Nn;r.moveTo(-t+s,-i),r.lineTo(t-s,-i),r.absarc(t-s,-i+s,s,-Math.PI/2,0),r.lineTo(t,i-s),r.absarc(t-s,i-s,s,0,Math.PI/2),r.lineTo(-t+s,i),r.absarc(-t+s,i-s,s,Math.PI/2,Math.PI),r.lineTo(-t,-i+s),r.absarc(-t+s,-i+s,s,Math.PI,Math.PI*1.5);let o=r.getSpacedPoints(120).map(l=>new v(l.x,Do+.006,l.y));o.pop();let a=O(new ao(new Cs(o,!0),160,.018,8,!0),Us("#ffffff",{roughness:.8,clearcoat:.04}),mt,"body");return a.visible=!1,a})();function $0(n){let e=se(_n,n*.45,.6,0),t=O(new ss(.074,.12,8,20),De.sleeve,e,"arm");t.position.y=-.095;let i=se(e,0,-.19,0),s=O(new ss(.068,.1,8,20),De.fore,i,"arm");s.position.y=-.085;let r=se(i,0,-.13,0),o=se(i,0,-.205,0),a=se(o),l=se(a);l.scale.x=n;let c=O(new Ke(1,32,22),De.shade,l,"arm");c.scale.set(.078,.084,.064);let h=O(new Ke(1,24,16),De.shade,l,"arm");h.scale.set(.05,.03,.045),h.position.set(.02,.05,-.01);let u=se(l);u.rotation.order="YXZ",[0,1,2].forEach(()=>O(new Ft,De.shade,u,"arm"));let f=se(l);O(new ss(.024,.036,6,14),De.shade,f,"arm").position.y=-.026;let d=se(l),g=se(d);g.scale.x=n;let y={g:e,elbow:i,upper:t,fore:s,hand:o,handUp:a,side:l,palm:c,fingers:u,thumb:f,holdIn:d,holdFix:g,wrist:r,s:n,grip:"",upright:0};return vn(y,"open"),y}var tf=new Map,Ub=new ss(.02,.05,6,14);function o0(n,e,t=.022){let i=n.toFixed(3)+":"+e.toFixed(2)+":"+t;return tf.has(i)||tf.set(i,new An(n,t,12,24,e)),tf.get(i)}function vn(n,e,t=.09,i={}){let s=[e,t,i.dz,i.dy,i.dt,i.w,i.h,i.rf].join(":");if(n.grip===s)return;n.grip=s;let r=n.fingers,o=n.thumb,a=n.holdIn;r.rotation.set(0,0,0),r.position.set(0,0,0),r.scale.set(1,1,1),o.rotation.set(0,0,0),o.position.set(0,0,0),a.position.set(0,0,0),a.rotation.set(0,0,0);let l=r.children,c=(h,u,f,d,g)=>l.forEach((y,p)=>{y.geometry=o0(h+(g?g[p]:0),u[p],d),y.position.set(0,0,f[p]),y.rotation.set(0,0,0)});if(e==="wrap"){let h=new v(.005,-.005,t+.045+(i.dz||0));c(t+.016,[Math.PI*.8,Math.PI*.86,Math.PI*.72],[-.036,.002,.04],.022,i.rf),r.rotation.set(Math.PI/2,Math.PI*.32,0),r.position.copy(h);let u=Math.PI*.74,f=t+.026+(i.dt||0);o.position.set(h.x+Math.cos(u)*f,h.y+.03,h.z+Math.sin(u)*f),o.rotation.set(.35,0,-.5),a.position.copy(h)}else if(e==="flat"){let h=i.w||.13,u=i.t||.018,f=new v(0,0,.064+u/2+(i.dz||0)),d=u/2+.017;c(d,[Math.PI*1.08,Math.PI*1.12,Math.PI*1.02],[-.036,.002,.04],.02),r.rotation.set(Math.PI/2,Math.PI/2,0),r.position.set(f.x+h/2-d+.022,f.y,f.z),o.position.set(f.x-h/2-.006,f.y+.035,f.z+.004),o.rotation.set(0,0,.18),a.position.copy(f)}else if(e==="cradle"){let h=i.h||.12;c(.05,[Math.PI*.42,Math.PI*.46,Math.PI*.4],[-.034,0,.034],.021),r.rotation.set(Math.PI/2,-Math.PI*.5,0),r.position.set(0,.03,.03),o.position.set(-.06,.05,.02),o.rotation.set(.2,0,.5),a.position.set(0,.084+h+(i.dy||0),.01+(i.dz||0))}else if(e==="peace")l.forEach((h,u)=>{u<2?(h.geometry=Ub,h.position.set(u?.024:-.022,.118,.012),h.rotation.set(-.12,0,u?-.22:.24)):(h.geometry=o0(.026,Math.PI*1.25,.02),h.position.set(.035,.03,.052),h.rotation.set(0,Math.PI/2,0))}),o.position.set(-.03,.03,.06),o.rotation.set(1,0,-1.4);else if(e==="fist"){let h=new v(0,-.01,.05);c(.026,[Math.PI*1.3,Math.PI*1.35,Math.PI*1.2],[-.032,0,.032],.02),r.rotation.set(Math.PI/2,Math.PI*.42,0),r.position.copy(h),o.position.set(-.045,.035,.07),o.rotation.set(1,0,-1.3),a.position.copy(h)}else e==="pinch"?(c(.04,[Math.PI*.62,Math.PI*.55,Math.PI*.45],[-.026,0,.026],.02),r.rotation.set(0,Math.PI/2,Math.PI*.12),r.position.set(0,.04,.05),o.position.set(-.05,.05,.05),o.rotation.set(.2,0,-2.4),a.position.set(0,.09+(i.dy||0),.06)):(c(.045,[Math.PI*.45,Math.PI*.5,Math.PI*.42],[-.034,0,.034],.021),r.rotation.set(0,0,-Math.PI*.22),r.position.set(.012,-.03,0),o.position.set(-.055,0,.035),o.rotation.set(.4,0,-.75))}var Ut=$0(-1),pt=$0(1),pi=se(_n,0,.74,0),ft=se(pi,0,.5,0),jc=O(new He(1.28,1.08,1,7,Hn),De.shell,ft,"head"),j0=O(new He(1.12,1.08,.98,7,Lo),De.shell,ft,"head"),wf=O(zs(1,.68,0,0,_i,Hn,.004),Kc,ft,"head"),Tf=O(zs(.76,.5,0,-.03,Ua,Lo,.004),Kc,ft,"head");wf.castShadow=Tf.castShadow=!1;var uf=new fi({color:0,emissive:new ge("#34d399"),emissiveIntensity:1.4,roughness:.4}),Qc=[-1,1].map(n=>{let e=O(new Ke(.135,32,20),De.shade,ft,"head");e.position.set(n*.655,-.02,0),e.scale.set(.55,1,1);let t=O(new An(.075,.012,10,36),uf,e,"head");return t.rotation.y=Math.PI/2,t.position.x=n*.118,t.scale.set(1/.55*.55,1,1),t.castShadow=!1,e}),Uo=se(ft,0,.5,0),wa=O(new ke(.026,.032,.28,14),De.shade,Uo,"antenna");wa.position.y=.14;var bo=O(new Ke(.066,24,16),De.led,Uo,"antenna");bo.position.y=.3;var Q0=tt(128,128,qc([[0,"rgba(255,255,255,1)"],[.25,"rgba(255,255,255,0.45)"],[1,"rgba(255,255,255,0)"]])),Vs=new lr(new ar({map:Q0,color:3462041,transparent:!0,depthWrite:!1,blending:Oi,opacity:.9}));Vs.scale.setScalar(.5);Vs.userData.noHit=!0;bo.add(Vs);var Sr=new lr(Vs.material.clone());Sr.scale.setScalar(.42);Sr.userData.noHit=!0;Sr.position.z=.06;$c.add(Sr);var za=new dr(3462041,.9,2.2,2);za.position.set(0,-.05,.85);ft.add(za);var em=se(ft,0,.54,0),Ta=se(ft,0,.02,.5),tm=se(ft),_r=se(mt),a0=se(mt),l0=se(mt),qi=se(ft,.27,.12,.42);{let n=[new v(0,0,0),new v(.05,.16,.03),new v(-.02,.34,.05),new v(.07,.52,.04),new v(.16,.66,.02)],e=new Cs(n);O(new ao(e,40,.022,8),ee("#16a34a",{roughness:.6}),qi,"plant");let t=(r,o,a,l)=>{let c=e.getPoint(r),h=O(new Ke(1,18,12),ee(l,{roughness:.5}),qi,"plant");h.position.copy(c),h.scale.set(.13*a,.045*a,.06*a),h.rotation.set(.2,0,o),h.translateX(.1*a*Math.sign(o))};t(.3,.6,1,"#22c55e"),t(.52,-.7,.9,"#4ade80"),t(.74,.5,.8,"#22c55e");let i=e.getPoint(1),s=se(qi,i.x,i.y,i.z);for(let r=0;r<6;r++){let o=r/6*Math.PI*2,a=O(new Ke(.055,16,12),ee("#f9a8d4",{roughness:.5,sheen:1,sheenColor:new ge("#fff")}),s,"plant");a.position.set(Math.cos(o)*.065,Math.sin(o)*.065,0),a.scale.z=.5}O(new Ke(.04,16,12),ee("#fde047",{roughness:.6}),s,"plant").position.z=.02,s.rotation.x=-.4}qi.scale.setScalar(.001);qi.visible=!1;var Oa=se(Tt);{let n=ee("#22c55e",{roughness:.7,clearcoat:0}),e=ee("#16a34a",{roughness:.7,clearcoat:0});for(let t=0;t<26;t++){let i=fe(0,Math.PI*2),s=fe(.38,1.05),r=se(Oa,Math.cos(i)*s-.15,0,Math.sin(i)*s*.8);for(let o=0;o<3;o++){let a=O(new rs(.018,fe(.08,.17),5),o%2?n:e,r);a.position.set(fe(-.03,.03),.05,fe(-.03,.03)),a.rotation.z=fe(-.4,.4),a.rotation.x=fe(-.3,.3)}if(t%6===0){let o=O(new Ke(.022,10,8),ee("#f8fafc"),r);o.position.set(0,.14,0),O(new Ke(.01,8,6),ee("#fde047"),o).position.z=.016}}}Oa.scale.setScalar(.001);Oa.visible=!1;function mc(n,e,t=512,i=256,s){return tt(t,i,(r,o,a)=>{r.fillStyle=n,r.fillRect(0,0,o,a),e&&e(r,o,a)},s?{repeat:s}:{})}var nm=(n,e,t,i,s="\xA3")=>{n.fillStyle="#fbbf24",n.beginPath(),n.arc(e,t,i,0,7),n.fill(),n.strokeStyle="#b45309",n.lineWidth=i*.12,n.beginPath(),n.arc(e,t,i*.72,0,7),n.stroke(),n.fillStyle="#92400e",n.font=`800 ${i*1.1}px 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText(s,e,t+i*.06)},Nb=(n,e,t)=>{n.fillStyle="#1e3a8a";for(let i=t*.06;i<t;i+=t/5.2)n.fillRect(0,i,e,t/14)},zb=(n,e,t)=>{let i=Fa(7);for(let s=0;s<26;s++){let r=i()*e,o=i()*t,a=10+i()*14;n.fillStyle="#15803d",n.beginPath(),n.ellipse(r+a,o+a*.6,a*.9,a*.35,.6,0,7),n.fill(),n.fillStyle=s%3?"#fde68a":"#fff7ed";for(let l=0;l<5;l++){let c=l/5*Math.PI*2;n.beginPath(),n.arc(r+Math.cos(c)*a*.55,o+Math.sin(c)*a*.55,a*.45,0,7),n.fill()}n.fillStyle="#ea580c",n.beginPath(),n.arc(r,o,a*.28,0,7),n.fill()}};function Fa(n){return()=>{n|=0,n=n+1831565813|0;let e=Math.imul(n^n>>>15,1|n);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var Mo="\uFF71\uFF72\uFF73\uFF74\uFF75\uFF76\uFF77\uFF78\uFF79\uFF7A\uFF7B\uFF7C\uFF7D\uFF7E\uFF7F\uFF80\uFF81\uFF82\uFF83\uFF84\uFF85\uFF86\uFF87\uFF88\uFF89\uFF8A\uFF8B\uFF8C\uFF8D\uFF8E\uFF8F\uFF90\uFF91\uFF92\uFF93\uFF94\uFF95\uFF96\uFF97\uFF98\uFF99\uFF9A\uFF9B\uFF9C\uFF9D0123456789\xA3$";function im(n,e,t,i={}){let s=tt(n,e,d=>{d.fillStyle="#000",d.fillRect(0,0,n,e)},i.repeat?{repeat:i.repeat}:{}),r=s.image,o=r.getContext("2d"),a=Math.floor(n/t),l=Math.ceil(e/t),c=Fa(i.seed||17),h=Array.from({length:a},()=>({y:-c()*l,v:.5+c()*.9})),u=0,f=d=>{if(u+=d,u<1/18)return;let g=u;u=0,o.fillStyle=`rgba(0,0,0,${i.fade??.16})`,o.fillRect(0,0,n,e),o.font=`700 ${t*.92}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'MS Gothic', monospace`,o.textAlign="center",o.textBaseline="middle",h.forEach((y,p)=>{let m=Math.floor(y.y);y.y+=y.v*g*18*(i.speed||1);let x=Math.floor(y.y);if(x<0||x===m)return;let _=p*t+t/2,M=x*t+t/2,U=Mo[Math.floor(Math.random()*Mo.length)];o.save(),o.translate(_,M-t),o.scale(-1,1),o.fillStyle=i.tail||"#16a34a",o.fillText(U,0,0),o.restore(),o.save(),o.translate(_,M),o.scale(-1,1),o.fillStyle=i.head||"#dcfce7",o.fillText(Mo[Math.floor(Math.random()*Mo.length)],0,0),o.restore(),x>l+4&&Math.random()<.08&&(y.y=-Math.random()*6,y.v=.5+Math.random()*.9)}),s.needsUpdate=!0};for(let d=0;d<90;d++)f(1/17);return{tex:s,step:f}}var sm=im(256,256,16,{seed:1,fade:.14}),Gs={tee:{base:"#10b981",sleeve:"#10b981",hem:"#047857",front:(n,e,t)=>nm(n,e*.5,t*.46,t*.2)},stripes:{base:"#f8fafc",sleeve:"#f8fafc",hem:"#1e3a8a",all:Nb},hawaiian:{base:"#f97316",sleeve:"#f97316",hem:"#c2410c",all:zb,front:(n,e,t)=>{n.fillStyle="rgba(0,0,0,0.12)",n.fillRect(e*.495,0,e*.012,t),n.fillStyle="#fff7ed",[.25,.5,.75].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,7,0,7),n.fill()})}},hoodie:{base:"#64748b",sleeve:"#64748b",long:!0,hem:"#475569",front:(n,e,t)=>{n.fillStyle="#4b5a70",n.beginPath(),n.moveTo(e*.3,t*.95),n.lineTo(e*.34,t*.55),n.lineTo(e*.66,t*.55),n.lineTo(e*.7,t*.95),n.closePath(),n.fill(),n.strokeStyle="#f1f5f9",n.lineWidth=7,n.lineCap="round",n.beginPath(),n.moveTo(e*.45,0),n.lineTo(e*.44,t*.34),n.moveTo(e*.55,0),n.lineTo(e*.56,t*.3),n.stroke()}},varsity:{base:"#1e3a8a",sleeve:"#f1f5f9",long:!0,hem:"#f8fafc",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.42}px Fredoka, 'DM Sans', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("S",e*.32,t*.42),[.2,.42,.64].forEach(i=>{n.beginPath(),n.arc(e*.56,t*i,8,0,7),n.fill()}),n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)},all:(n,e,t)=>{n.fillStyle="#f8fafc",n.fillRect(0,t*.86,e,t*.04),n.fillRect(0,t*.93,e,t*.04)}},puffer:{base:"#0ea5e9",sleeve:"#0ea5e9",long:!0,hem:"#0369a1",puffy:!0,extra:"puffer_collar",all:(n,e,t)=>{for(let i=0;i<t;i+=t/6){let s=n.createLinearGradient(0,i,0,i+t/6);s.addColorStop(0,"rgba(255,255,255,0.18)"),s.addColorStop(.55,"rgba(255,255,255,0)"),s.addColorStop(1,"rgba(0,0,0,0.22)"),n.fillStyle=s,n.fillRect(0,i,e,t/6)}},front:(n,e,t)=>{n.fillStyle="#e2e8f0",n.fillRect(e*.495,0,e*.012,t)}},denim:{base:"#3b6ea5",sleeve:"#3b6ea5",long:!0,hem:"#284f78",all:(n,e,t)=>{n.strokeStyle="rgba(255,255,255,0.08)",n.lineWidth=2;for(let i=-t;i<e;i+=6)n.beginPath(),n.moveTo(i,0),n.lineTo(i+t,t),n.stroke()},front:(n,e,t)=>{n.strokeStyle="#f59e0b",n.setLineDash([6,5]),n.lineWidth=3,[[.28,.25],[.6,.25]].forEach(([i,s])=>{n.strokeRect(e*i,t*s,e*.12,t*.2)}),n.beginPath(),n.moveTo(e*.5,0),n.lineTo(e*.5,t),n.stroke(),n.setLineDash([]),n.fillStyle="#d1d5db",[.2,.45,.7].forEach(i=>{n.beginPath(),n.arc(e*.52,t*i,6,0,7),n.fill()})}},football:{base:"#16a34a",sleeve:"#f8fafc",hem:"#f8fafc",all:(n,e,t)=>{n.fillStyle="#15803d";for(let i=0;i<e;i+=40)n.fillRect(i,0,20,t)},front:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.55}px -apple-system, Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("10",e*.5,t*.5)},back:(n,e,t)=>{n.fillStyle="#f8fafc",n.font=`800 ${t*.25}px -apple-system, Arial`,n.textAlign="center",n.fillText("STASH",e/2,t*.3),n.font=`800 ${t*.5}px -apple-system, Arial`,n.fillText("10",e/2,t*.75)}},tiedye:{base:"#f472b6",sleeve:"#f472b6",hem:"#be185d",all:(n,e,t)=>{let i=["#f472b6","#fde047","#60a5fa","#a78bfa","#34d399"];for(let s=Math.max(e,t);s>0;s-=18){n.fillStyle=i[Math.floor(s/18)%i.length],n.beginPath();for(let r=0;r<Math.PI*2;r+=.1){let o=s+Math.sin(r*6+s*.05)*10;n.lineTo(e/2+Math.cos(r)*o,t*.45+Math.sin(r)*o*.8)}n.fill()}}},founderjacket:{base:"#6b4226",sleeve:"#6b4226",long:!0,hem:"#4a2c18",extra:"founder_collar",leather:!0,open:.13,all:(n,e,t)=>{let i=Fa(11);for(let s=0;s<2600;s++)n.fillStyle=i()<.5?"rgba(255,236,214,0.05)":"rgba(40,20,8,0.28)",n.fillRect(i()*e,i()*t,1.5,1.5);n.strokeStyle="rgba(255,236,214,0.07)",n.lineWidth=2;for(let s=0;s<9;s++){let r=i()*t,o=i()*e;n.beginPath(),n.moveTo(o,r),n.quadraticCurveTo(o+30,r-6,o+60+i()*40,r+2),n.stroke()}},front:(n,e,t)=>{let s=e*.37,r=e*(.5+.13);n.fillStyle="#16181d",n.fillRect(s,-t*.2,r-s,t*1.4),[[s,1],[r,-1]].forEach(([o,a])=>{let l=n.createLinearGradient(o,0,o+a*e*.05,0);l.addColorStop(0,"rgba(0,0,0,0.6)"),l.addColorStop(1,"rgba(0,0,0,0)"),n.fillStyle=l,n.fillRect(Math.min(o,o+a*e*.05),-t*.2,e*.05,t*1.4)}),n.fillStyle="#16181d",n.beginPath(),n.moveTo(s,-t*.2),n.lineTo(e*.5,t*.08),n.lineTo(r,-t*.2),n.closePath(),n.fill(),[-1,1].forEach(o=>{let a=e*(.5+o*.13);n.fillStyle="#4a2c18",n.beginPath(),n.moveTo(a,-t*.2),n.lineTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.closePath(),n.fill(),n.strokeStyle="rgba(255,236,214,0.22)",n.lineWidth=3,n.beginPath(),n.moveTo(a+o*e*.17,-t*.2),n.lineTo(a+o*e*.03,t*.42),n.lineTo(a,t*.46),n.lineTo(a,t*1.2),n.stroke(),n.strokeStyle="#a8a29e",n.lineWidth=3,n.setLineDash([5,4]),n.beginPath(),n.moveTo(a+o*7,t*.48),n.lineTo(a+o*7,t*1.2),n.stroke(),n.setLineDash([])}),us(n,e*.24,t*.62,t*.28,{fg:"#fef3c7",dot:"#22c55e"})},back:(n,e,t)=>{us(n,e/2,t*.42,t*.5,{fg:"#fef3c7",dot:"#22c55e"})}},suit:{base:"#111827",sleeve:"#111827",long:!0,hem:"#030712",front:(n,e,t)=>{n.fillStyle="#f8fafc",n.beginPath(),n.moveTo(e*.38,0),n.lineTo(e*.62,0),n.lineTo(e*.5,t*.72),n.closePath(),n.fill(),n.fillStyle="#dc2626",n.beginPath(),n.moveTo(e*.47,t*.04),n.lineTo(e*.53,t*.04),n.lineTo(e*.545,t*.5),n.lineTo(e*.5,t*.62),n.lineTo(e*.455,t*.5),n.closePath(),n.fill(),n.strokeStyle="#374151",n.lineWidth=5,n.beginPath(),n.moveTo(e*.36,0),n.lineTo(e*.48,t*.75),n.moveTo(e*.64,0),n.lineTo(e*.52,t*.75),n.stroke(),n.fillStyle="#4b5563",[.8,.92].forEach(i=>{n.beginPath(),n.arc(e*.5,t*i,7,0,7),n.fill()})}}};function Ob(n,e,t,i,s){n.beginPath();for(let r=0;r<10;r++){let o=r/10*Math.PI*2-Math.PI/2,a=r%2?s:i;n.lineTo(e+Math.cos(o)*a,t+Math.sin(o)*a)}n.closePath(),n.fill()}var nf=new Map;function c0(n,e,t){n.save(),n.translate(0,e*.1),n.scale(1,.68),t(),n.restore()}function h0(n,e,t){if(e&&t){n.roughness!==.34&&(n.roughness=.34,n.clearcoat=.55,n.sheen=.08,n.needsUpdate=!0);return}let i=e?.78:.42,s=e?.04:.6,r=e?.22:0;n.roughness===i&&n.sheen===r||(n.roughness=i,n.clearcoat=s,n.sheen=r,n.sheenColor=new ge("#ffffff"),n.sheenRoughness=.6,n.needsUpdate=!0)}function rm(n,e,t=1){let i=n+"@"+t;if(nf.has(i))return nf.get(i);let s=(u,f,d)=>{u.save(),u.translate(f/2,0),u.scale(1/t,1),u.translate(-f/2,0),d(),u.restore()},r={roughness:.78,clearcoat:.04,sheen:.22,sheenColor:new ge("#ffffff"),sheenRoughness:.6,clippingPlanes:[Ia],clipShadows:!0},o=e.all?mc(e.base,e.all,256,256):null,a=new Be({color:"#ffffff",map:o||mc(e.base,null,8,8),...r}),l=new Be({color:"#ffffff",map:mc(e.base,(u,f,d)=>{e.all&&e.all(u,f,d),e.front&&c0(u,d,()=>s(u,f,()=>e.front(u,f,d)))}),...r}),c=e.back?new Be({color:"#ffffff",map:mc(e.base,(u,f,d)=>c0(u,d,()=>s(u,f,()=>e.back(u,f,d)))),...r}):a,h=[a,a,a,a,l,c];return e.leather&&h.forEach(u=>{u.roughness=.34,u.clearcoat=.55,u.clearcoatRoughness=.35,u.sheen=.08}),nf.set(i,h),h}var Et=new Map,om=[];function os(n,e){om.push({obj:n,fn:e})}function Ec(n,e,t,i,s=20){return O(new rs(n,e,s),t,i,"item")}function u0(n,e,t,i=1){let s=se(n);return[-1,1].forEach(r=>{let o=Ec(.13*i,.23*i,ee(e,{roughness:.5}),s);o.position.x=r*.11*i,o.rotation.z=r*Math.PI/2,o.scale.z=.55}),O(new Ke(.058*i,16,12),ee(t),s,"item"),s}function Xt(n,e,t,i,s=!1,r=64){let o=new Cs(n,s);return O(new ao(o,r,e,10,s),t,i,"item")}function am(n,e,t,i,s){let r=O(new Ke(1,40,20,0,Math.PI*2,0,Math.PI/2),i,s,"item");return r.scale.set(n,e,t),r}var f0=tt(256,32,(n,e,t)=>{n.fillStyle="#000",n.fillRect(0,0,e,t),n.strokeStyle="#fff",n.lineWidth=6;for(let i=0;i<8;i++)n.beginPath(),n.ellipse(i*32+16,t/2,13,9,0,0,7),n.stroke()},{linear:!0,repeat:[18,1]}),ln={full:{key:"f",half:_i,r:Hn,screenTop:.34,pods:!1},pods:{key:"p",half:_i,r:Hn,screenTop:.34,pods:!0},baby:{key:"b",half:Ua,r:Lo,screenTop:.22,pods:!1}},lm=new v(0,1,0),d0=new v,Fb=new v,Aa=n=>e=>Ro(e,n.half,n.r),mi=n=>Ro(Fb.set(n.x,n.y-jt,n.z),It,zt);function cm(n,e,t,i,s=2){let r=0,o=s;for(let a=0;a<28;a++){let l=(r+o)/2;d0.copy(t).multiplyScalar(l).add(e),n(d0)<i?r=l:o=l}return t.clone().multiplyScalar((r+o)/2).add(e)}function Fs(n,e,t,i=0){let s=new v(0,n.half[1]-n.r,0);return cm(Aa(n),s,new v(Math.cos(t)*Math.sin(e),Math.sin(t),Math.cos(t)*Math.cos(e)),i)}function ff(n,e,t,i=0){let s=-1.45,r=Math.PI/2;for(let o=0;o<24;o++){let a=(s+r)/2;Fs(n,e,a,i).y<t?s=a:r=a}return(s+r)/2}var xr=(n,e,t,i=0)=>Fs(n,e,ff(n,e,t,i),i);function Eo(n,e,t=.002){let i=new v,s=(r,o,a)=>n(i.set(e.x+r,e.y+o,e.z+a));return new v(s(t,0,0)-s(-t,0,0),s(0,t,0)-s(0,-t,0),s(0,0,t)-s(0,0,-t)).normalize()}function wr(n,e,t){for(let i=0;i<6;i++){let s=n(e)-t;if(Math.abs(s)<1e-4)break;e.addScaledVector(Eo(n,e),-s)}return e}var p0=(n,e)=>(n.quaternion.setFromUnitVectors(lm,e.clone().normalize()),n),So=n=>Array.from({length:n},(e,t)=>-Math.PI+2*Math.PI*t/n);function cs(n,e=!0){let t=n[0].length,i=e?t+1:t,s=n.length,r=new Float32Array(i*s*3),o=new Float32Array(i*s*2),a=[];for(let c=0;c<s;c++)for(let h=0;h<i;h++){let u=n[c][h%t],f=c*i+h;r[f*3]=u.x,r[f*3+1]=u.y,r[f*3+2]=u.z,o[f*2]=h/(i-1),o[f*2+1]=c/(s-1)}for(let c=0;c<s-1;c++)for(let h=0;h<i-1;h++){let u=c*i+h,f=u+1,d=u+i,g=d+1;a.push(u,f,d,f,g,d)}let l=new Ft;if(l.setAttribute("position",new wn(r,3)),l.setAttribute("uv",new wn(o,2)),l.setIndex(a),l.computeVertexNormals(),e){let c=l.attributes.normal;for(let h=0;h<s;h++){let u=h*i,f=u+t,d=c.getX(u)+c.getX(f),g=c.getY(u)+c.getY(f),y=c.getZ(u)+c.getZ(f),p=Math.hypot(d,g,y)||1;c.setXYZ(u,d/p,g/p,y/p),c.setXYZ(f,d/p,g/p,y/p)}}return l}function Ns(n,{yb:e,yt:t=null,off:i=.03,n:s=72,m:r=26}){let o=So(s),a=typeof i=="function"?i:()=>i,l=o.map(u=>ff(n,u,e(u),a(0,u))),c=o.map(u=>t?ff(n,u,t(u),a(1,u)):Math.PI/2),h=[];for(let u=0;u<=r;u++){let f=u/r;h.push(o.map((d,g)=>Fs(n,d,qt(l[g],c[g],f),a(f,d))))}return{geo:cs(h),rings:h,A:o}}function df(n,e,{w:t,dy:i=()=>0,thick:s=.022,steps:r=7,closeU:o=!0}){let a=n.map((h,u)=>{let f=n[(u-1+n.length)%n.length],d=n[(u+1)%n.length],y=!o&&(u===0||u===n.length-1)?u===0?n[1].clone().sub(h):h.clone().sub(n[u-1]):d.clone().sub(f);return new v(-y.z,0,y.x).normalize()}),l=(h,u)=>n.map((f,d)=>f.clone().addScaledVector(a[d],t(e[d])*h).add(new v(0,i(h,e[d])+u,0))),c=[];for(let h=0;h<=r;h++)c.push(l(h/r,-s/2));for(let h=r;h>=0;h--)c.push(l(h/r,s/2));return c.push(c[0]),cs(c,o)}function br(n,e,{w:t=.06,t:i=.016,off:s=.022,closed:r=!1,seg:o=90}={}){let l=new Cs(e.map(u=>wr(n,u.clone(),s+i/2)),r).getSpacedPoints(o);r&&l.pop();let c=l.length,h=l.map((u,f)=>{let d=wr(n,u.clone(),s+i/2),g=Eo(n,d),y=r||f>0&&f<c-1?l[(f+1)%c].clone().sub(l[(f-1+c)%c]):f===0?l[1].clone().sub(l[0]):l[f].clone().sub(l[f-1]),p=new v().crossVectors(y.normalize(),g).normalize(),m=(x,_)=>d.clone().addScaledVector(p,x*t/2).addScaledVector(g,_*i/2);return[m(1,1),m(1,-1),m(-1,-1),m(-1,1)]});return r&&h.push(h[0]),cs(h,!0)}function ba(n,e,t,i,s=.01){let r=n.attributes.position;for(let o=0;o<r.count;o++){let a=r.getX(o),l=r.getY(o),c=r.getZ(o),h=Lt(e<0?(c-(t-i))/i:(t+i-c)/i,0,1);r.setZ(o,c+(e*(ei(It,zt,a,l-jt)+s)-t)*Math.pow(h,1.5))}return n.computeVertexNormals(),n}function sf(n,e,t,i,s=.062){[-1,1].forEach(o=>{let a=[[.2,i,-.33],[.22,.79,-.12],[.22,.79,.12],[.2,.68,.33],[.2,.5,.34],[.27,.3,.29],[.39,.22,.06],[.35,.23,-.2],[.22,t,-.32]].map(([c,h,u])=>new v(o*c,h,u));O(br(mi,a,{w:s,t:.016,off:.012}),e,n,"item").userData.underHead=!0,O(new He(.075,.034,.016,2,.006),De.silver,n,"item").position.copy(wr(mi,new v(o*.2,.44,.34),.032))}),O(br(mi,[new v(-.2,.57,.33),new v(0,.57,.34),new v(.2,.57,.33)],{w:.03,t:.012,off:.03,seg:30}),e,n,"item"),O(new He(.06,.04,.02,2,.008),ee("#0f172a",{roughness:.4}),n,"item").position.copy(wr(mi,new v(0,.57,.34),.046))}var kb=new v(0,1.24,0);function Ds(n,{dip:e=0,out:t=0,n:i=72,from:s=null,to:r=null}={}){let o=s!==null,a=new v,l=h=>Array.from({length:i},(u,f)=>{let d=o?qt(s,r,f/(i-1)):-Math.PI+2*Math.PI*f/i,g=Math.max(0,Math.cos(d));return cm(mi,new v(0,h-e*Math.pow(g,1.6),0),new v(Math.sin(d),0,Math.cos(d)),n+t+.004)}),c=.78;for(;c>.5&&l(c).some(h=>Ro(a.copy(h).sub(kb),_i,Hn)<n+.012);)c-=.005;return l(c)}function us(n,e,t,i,s={}){let r=(o,a)=>[e+o*i,t+a*i];n.save(),s.bg&&(mn(n,e-i/2,t-i/2,i,i,i*.22),n.fillStyle=s.bg,n.fill()),n.fillStyle=s.fg||"#ffffff",n.strokeStyle=s.fg||"#ffffff",n.lineCap="butt",n.lineJoin="round",n.lineWidth=i*.08,n.font=`800 ${i*.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("$",...r(0,-.08)),n.beginPath(),n.moveTo(...r(-.37,-.04)),n.lineTo(...r(-.17,.16)),n.moveTo(...r(.37,-.04)),n.lineTo(...r(.17,.16)),n.stroke(),n.beginPath(),n.moveTo(...r(-.37,.15)),n.lineTo(...r(0,.35)),n.lineTo(...r(.37,.15)),n.stroke(),n.fillStyle=s.dot||"#22c55e",n.beginPath(),n.arc(...r(.3,-.3),i*.08,0,7),n.fill(),n.restore()}var hm=(n={})=>tt(256,256,(e,t,i)=>{n.fill&&(e.fillStyle=n.fill,e.fillRect(0,0,t,i)),us(e,t/2,i/2,t*(n.size||.86),n)});function hs(n,e,t={}){let i=new it(t.round?new Hi(e/2,40):new Tn(e,e),new Be({map:hm(t),transparent:!t.fill&&!t.bg,roughness:t.roughness??.5,clearcoat:t.clearcoat??.3,alphaTest:.05}));return i.userData.part="item",n.add(i),i}var Bb=.7;function Hb(n,e,t=.7,i=1.06){let s=se(null),r=new Tn(1,1,12,16),o=r.attributes.position.array.slice(),a=new Be({color:n,roughness:.6,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:sn}),l=new Be({color:e,roughness:.55,sheen:1,sheenColor:new ge("#ffffff"),sheenRoughness:.5,side:zi}),c=O(r,a,s,"item"),h=O(r,l,s,"item");c.castShadow=!0,h.castShadow=!1;let u=r.attributes.position,f=d=>{for(let g=0;g<u.count;g++){let y=o[g*3]+.5,p=o[g*3+1]+.5,m=qt(i,.6,p),x=(y-.5)*m,_=Bb+qt(-t,0,p),M=1-p,U=2*y-1,I=-.33-.16*M-.1*(1-U*U)*(.4+M)+Math.sin(d*2.3+p*5+y*3.2)*.03*M,A=-(ei(It,zt,x,_-jt)+.014);u.setXYZ(g,x,_,qt(A,Math.min(A,I),dt(M/.3)))}u.needsUpdate=!0,r.computeVertexNormals()};return f(0),zn(c).userData.soft.live=!0,os(s,d=>{s.visible&&s.parent&&s.parent.visible&&f(d)}),s}var Cn={matcha:{type:"wrap",r:.095,dz:.005,dt:-.01,rf:[0,-.009,-.018],kind:"drink"},boba:{type:"wrap",r:.088,dz:.005,dt:-.01,rf:[0,0,-.009],kind:"drink"},coffee:{type:"wrap",r:.08,dz:.005,dt:-.01,rf:[0,0,-.012],kind:"drink"},icecream:{type:"wrap",r:.052,dz:.005,rf:[0,-.015,-.024],kind:"icecream"},coin:{type:"pinch",dy:.024,kind:"coin"},receipt:{type:"pinch",dy:-.03,kind:"receipt"},balloon:{type:"fist",kind:"balloon"},phone:{type:"flat",w:.13,t:.018,kind:"phone"},piggy:{type:"cradle",h:.122,kind:"piggy"}};function m0(n,e){let t=se(null,0,-n.half[1],0),i=n.screenTop,s=tt(1024,256,(p,m,x)=>{p.fillStyle=e.crown,p.fillRect(0,0,m,x),p.fillStyle="rgba(255,255,255,0.05)";for(let _=0;_<x;_+=4)p.fillRect(0,_,m,1);p.strokeStyle=e.seam,p.lineWidth=5;for(let _=0;_<=6;_++)p.beginPath(),p.moveTo(_*m/6,x),p.lineTo(_*m/6,0),p.stroke();p.fillStyle=e.seam;for(let _=0;_<6;_++)p.beginPath(),p.arc((_+.5)*m/6,x*.2,4,0,7),p.fill();(e.backward?[0,m]:[m*.5]).forEach(_=>{p.save(),p.translate(_,x*.6),p.scale(.62,1),us(p,0,0,x*.48,e.logo),p.restore()}),e.extra&&e.extra(p,m,x)}),r=p=>i+.04-.11*(1-Math.cos(p))/2,o=Ns(n,{yb:r,off:p=>.026+.018*Math.sin(p*Math.PI)}),a=new Be({map:s,roughness:.78,clearcoat:.05,sheen:.4,side:vt});O(o.geo,a,t,"item");let l=ee(e.brim,{roughness:.7,side:vt});O(new Ke(.036,16,12),l,t,"item").position.copy(Fs(n,0,Math.PI/2,.035)),Xt(o.rings[0],.012,l,t,!0,144);let c=e.backward?Math.PI:0,h=p=>p-c,u=Array.from({length:41},(p,m)=>c+qt(-1.3,1.3,m/40)),f=u.map(p=>xr(n,p,r(p)+.01,.04)),d=p=>(e.backward?.3:.36)*Math.pow(Math.max(0,Math.cos(h(p)/1.3*Math.PI/2)),.55)+.004,g=(p,m)=>(e.backward?-.02*p:-.06*p-.03*p*p)-.05*(h(m)/1.3)*(h(m)/1.3)*p*Math.min(1,d(m)/.12),y=O(df(f,u,{closeU:!1,w:d,dy:g,thick:.024}),l,t,"item");if(y.castShadow=!0,e.edge){let p=u.map((m,x)=>{let _=f[x],M=new v(_.x,0,_.z).normalize();return _.clone().addScaledVector(M,d(m)-.004).add(new v(0,g(1,m)-.006,0))});Xt(p,.009,new fi({color:"#052e16",emissive:new ge(e.edge),emissiveIntensity:1.6}),t,!1,80)}return t}var vr={bow:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=xr(n,.95,n.half[1]-.075,.02),i=Eo(Aa(n),t),s=u0(e,"#f472b6","#db2777");return s.position.copy(t).addScaledVector(i,.042),s.quaternion.setFromUnitVectors(new v(0,0,1),i),s.rotateZ(-.4),e},beanie:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=(f,d,g)=>tt(1024,32,(y,p,m)=>{y.fillStyle=f,y.fillRect(0,0,p,m);let x=p/g;for(let _=0;_<g;_++){let M=y.createLinearGradient(_*x,0,(_+1)*x,0);M.addColorStop(0,d),M.addColorStop(.5,f),M.addColorStop(1,d),y.fillStyle=M,y.fillRect(_*x,0,x,m)}}),s=f=>t+.035-.14*(1-Math.cos(f))/2,r=Ns(n,{yb:s,off:f=>.028+.05*f*f});O(r.geo,new Be({map:i("#f97316","#dc5f0c",70),roughness:.95,sheen:1,sheenColor:new ge("#fed7aa"),sheenRoughness:.7,side:vt}),e,"item");let o=Ns(n,{yb:f=>s(f)-.015,yt:f=>s(f)+.12,off:.062,m:6}),a=new Be({map:i("#c2410c","#9a3412",90),roughness:.95,sheen:1,sheenColor:new ge("#fdba74"),sheenRoughness:.7,side:vt});O(o.geo,a,e,"item"),[o.rings[0],o.rings[o.rings.length-1]].forEach(f=>Xt(f,.026,a,e,!0,144));let l=new Ke(.11,32,24),c=l.attributes.position,h=Fa(3);for(let f=0;f<c.count;f++){let d=1+(h()-.5)*.16;c.setXYZ(f,c.getX(f)*d,c.getY(f)*d,c.getZ(f)*d)}l.computeVertexNormals();let u=Fs(n,0,Math.PI/2,.078);return O(l,ee("#fdba74",{roughness:1,clearcoat:0,sheen:1,sheenColor:new ge("#fff7ed")}),e,"item").position.copy(u).add(new v(0,.085,0)),e},cap:(n=ln.full)=>m0(n,{crown:"#2563eb",seam:"#1e40af",brim:"#1e3a8a",logo:{fg:"#ffffff",dot:"#4ade80"}}),foundercap:(n=ln.full)=>m0(n,{crown:"#0d0f12",seam:"#1f2937",brim:"#08090b",logo:{fg:"#ffffff",dot:"#22c55e"},backward:!0,edge:"#22c55e",extra:(e,t,i)=>{e.fillStyle="#050608",e.beginPath(),e.ellipse(t*.5,i,t*.055,i*.3,0,Math.PI,0),e.fill(),e.fillStyle="#374151",mn(e,t*.43,i*.84,t*.14,i*.07,6),e.fill(),e.fillStyle="#9ca3af",[.455,.48,.505,.53].forEach(s=>{e.beginPath(),e.arc(t*s,i*.875,3.5,0,7),e.fill()}),e.save(),e.translate(t*.5,i*.52),e.scale(.62,1),us(e,0,0,i*.42,{fg:"#ffffff",dot:"#22c55e"}),e.restore()}}),bucket:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=tt(512,128,(c,h,u)=>{c.fillStyle="#84cc16",c.fillRect(0,0,h,u),c.fillStyle="rgba(0,0,0,0.07)";for(let f=0;f<h;f+=3)c.fillRect(f,0,1,u);for(let f=0;f<u;f+=3)c.fillRect(0,f,h,1)}),s=new Be({map:i,roughness:.85,sheen:.5,side:vt}),r=c=>t+.03-.05*(1-Math.cos(c))/2,o=Ns(n,{yb:r,off:c=>.034+.03*c});O(o.geo,s,e,"item");let a=Ns(n,{yb:c=>r(c)+.005,yt:c=>r(c)+.065,off:.05,m:3});O(a.geo,ee("#4d7c0f",{roughness:.7,side:vt}),e,"item");let l=O(df(o.rings[0],o.A,{w:()=>.21,dy:c=>-.075*c-.025*c*c,thick:.026}),s,e,"item");return l.castShadow=!0,e},headphones:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=Aa(n),i=-.02,s=n.pods?.745:n.half[0]+.004,r=s+.095,o=ee("#1f2937",{roughness:.38,clearcoat:.6}),a=ee("#f43f5e",{roughness:.7,sheen:.6}),l=[];for(let u=0;u<=20;u++){let f=qt(.22,Math.PI-.22,u/20);l.push(Fs(n,f<Math.PI/2?Math.PI/2:-Math.PI/2,f<Math.PI/2?f:Math.PI-f,.05))}O(br(t,l,{w:.1,t:.04,off:.03,seg:80}),o,e,"item");let c=O(new ss(.032,.34,6,16),a,e,"item");c.rotation.z=Math.PI/2,c.position.copy(Fs(n,0,Math.PI/2,.034)),c.scale.set(1,1,1.3);let h=new Be({map:hm({fill:"#1f2937",size:.62}),roughness:.4,clearcoat:.6});return[-1,1].forEach(u=>{let f=l[u>0?0:l.length-1],d=O(new ke(.17,.17,.13,40),[o,h,h],e,"item");d.rotation.z=Math.PI/2,d.rotation.x=u>0?0:Math.PI,d.position.set(u*r,i,0);let g=O(new ke(.135,.135,.032,32),a,e,"item");g.rotation.z=Math.PI/2,g.position.set(u*(s+.016),i,0),Xt([f,new v(u*qt(f.x*u,r,.6),qt(f.y,i+.17,.55),0),new v(u*r,i+.165,0)],.022,De.silver,e,!1,16)}),e},crown:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=De.gold,i=So(72),s=n.half[1]-.075,r=.16,o=i.map(l=>xr(n,l,s,.022)),a=(l,c)=>o.map(h=>new v(h.x*l,h.y+c,h.z*l));O(cs([a(1,0),a(1.03,r*.5),a(1.05,r)]),t,e,"item"),O(cs([a(.985,0),a(1.015,r*.5),a(1.035,r)]),ee("#a16207",{roughness:.5,metalness:.6,side:sn}),e,"item"),Xt(a(1.005,.004),.017,t,e,!0,144),Xt(a(1.045,r),.015,t,e,!0,144);for(let l=0;l<8;l++){let c=Math.round((l+.5)*72/8)%72,h=a(1.045,r)[c],u=new v(h.x,0,h.z).normalize(),f=se(e);f.position.copy(h),p0(f,lm.clone().addScaledVector(u,.22));let d=Ec(.05,.16,t,f,4);d.position.y=.075,d.rotation.y=Math.PI/4,O(new Ke(.026,12,10),t,f,"item").position.y=.165}return[["#ef4444",0],["#3b82f6",.62],["#10b981",-.62]].forEach(([l,c])=>{let h=Math.round((c+Math.PI)/(2*Math.PI)*72)%72,u=a(1.03,r*.48)[h],f=new v(u.x,0,u.z).normalize(),d=O(new ua(.042),new Be({color:l,roughness:.05,metalness:.1,clearcoat:1,emissive:l,emissiveIntensity:.25}),e,"item");d.position.copy(u).addScaledVector(f,.012),d.scale.set(1,1.2,.55),d.lookAt(d.position.clone().add(f))}),e},hoodie_hood:()=>{let n=se(null),e=ee("#64748b",{roughness:.85,clearcoat:0,sheen:.6}),t=Ds(.08,{out:.02,from:1.1,to:Math.PI*2-1.1,n:40}),i=t[0].y;zn(Xt(t,.08,e,n,!1,48)),[t[0],t[t.length-1]].forEach(r=>{zn(O(new Ke(.08,20,14),e,n,"item")).position.copy(r)});let s=ee("#e2e8f0",{roughness:.8});return[-1,1].forEach(r=>{let o=wr(mi,new v(r*.1,i-.02,.33),.04),a=wr(mi,new v(r*.11,i-.17,.34),.04);zn(Xt([o,o.clone().lerp(a,.5),a],.009,s,n,!1,10)),zn(O(new Ke(.016,10,8),s,n,"item")).position.copy(a)}),n},bowtie:()=>{let n=Sa(u0(null,"#f43f5e","#be123c",.72));return n.position.set(0,.6,.36),n},scarf:()=>{let n=se(null),e=ee("#10b981",{roughness:.9,clearcoat:0,sheen:1,sheenColor:new ge("#a7f3d0")}),t=Ds(.07),i=t[t.length/2];zn(Xt(t,.07,e,n,!0,96));let s=zn(O(new He(.14,.34,.05,3,.02),ee("#047857",{roughness:.9,clearcoat:0}),n,"item")),r=i.y-.17;return s.position.set(.17,r,ei(It,zt,.17,r-jt)+.032),s.rotation.z=.14,n},chain:()=>{let n=se(null),e=Ds(.018,{dip:.19}),t=e[e.length/2],i=De.gold.clone();i.bumpMap=f0,i.bumpScale=2,zn(Xt(e,.018,i,n,!0,120));let s=t.y-.065,r=Sa(O(new ke(.068,.068,.022,32),De.gold,n,"item"));return r.rotation.x=Math.PI/2,r.position.set(0,s,ei(It,zt,0,s-jt)+.016),n},chain67:()=>{let n=se(null),e=Ds(.022,{dip:.16}),t=e[e.length/2],i=De.silver.clone();i.bumpMap=f0,i.bumpScale=3,zn(Xt(e,.022,i,n,!0,120));let s=Sa(se(n,0,t.y+.005,ei(It,zt,0,t.y-.11-jt)+.04)),r=new Nn,o=.24,a=.16,l=.045;r.moveTo(-o/2+l,-a/2),r.lineTo(o/2-l,-a/2),r.quadraticCurveTo(o/2,-a/2,o/2,-a/2+l),r.lineTo(o/2,a/2-l),r.quadraticCurveTo(o/2,a/2,o/2-l,a/2),r.lineTo(-o/2+l,a/2),r.quadraticCurveTo(-o/2,a/2,-o/2,a/2-l),r.lineTo(-o/2,-a/2+l),r.quadraticCurveTo(-o/2,-a/2,-o/2+l,-a/2),O(new Vi(r,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:3}),De.gold,s,"item").position.set(0,-.11,-.005);let h=tt(256,172,(d,g,y)=>{let p=d.createLinearGradient(0,0,0,y);p.addColorStop(0,"#fff3c4"),p.addColorStop(.5,"#f5c542"),p.addColorStop(1,"#b7791f"),d.clearRect(0,0,g,y),d.font=`800 ${y*.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`,d.textAlign="center",d.textBaseline="middle",d.lineWidth=10,d.strokeStyle="#7c4a03",d.strokeText("67",g/2,y*.56),d.fillStyle=p,d.fillText("67",g/2,y*.56),d.fillStyle="#ffffff";for(let m=0;m<22;m++){let x=m/22,_=x<.5?qt(10,g-10,x*2):qt(g-10,10,(x-.5)*2),M=x<.5?9:y-9;d.beginPath(),d.arc(_,M,5,0,7),d.fill()}}),u=new it(new Tn(.235,.158),new Be({map:h,transparent:!0,metalness:.7,roughness:.25,emissive:"#ffffff",emissiveMap:h,emissiveIntensity:.35}));u.position.set(0,-.11,.032),u.userData.part="item",s.add(u);let f=O(new An(.025,.008,8,16),De.silver,s,"item");return f.position.y=-.02,os(s,d=>{s.rotation.z=Math.sin(d*1.7)*.06}),s.userData.sparkle=!0,n},matcha:()=>{let n=se(null,0,0,0),e=tt(64,256,(l,c,h)=>{let u=l.createLinearGradient(0,0,0,h);u.addColorStop(0,"#9bd067"),u.addColorStop(.42,"#7cb342"),u.addColorStop(.55,"#c8dfa6"),u.addColorStop(.62,"#f4f1e6"),u.addColorStop(1,"#f7f4ea"),l.fillStyle=u,l.fillRect(0,0,c,h),l.fillStyle="rgba(124,179,66,0.5)";for(let f=0;f<5;f++)l.beginPath(),l.ellipse(fe(0,c),fe(h*.5,h*.75),fe(6,16),fe(10,26),0,0,7),l.fill()});O(new ke(.088,.07,.22,32),new Be({map:e,roughness:.25,clearcoat:.5}),n,"item").position.y=0;let t=O(new ke(.098,.078,.27,32,1,!0),De.glass,n,"item");t.position.y=.02,t.castShadow=!1;let i=O(new Ke(.1,28,12,0,Math.PI*2,0,Math.PI/2),De.glass,n,"item");i.scale.y=.42,i.position.y=.155,i.castShadow=!1;let s=O(new An(.099,.008,8,32),ee("#e2e8f0"),n,"item");s.rotation.x=Math.PI/2,s.position.y=.155;for(let l=0;l<3;l++){let c=O(new He(.055,.055,.055,2,.012),new Be({color:"#e0f2fe",roughness:.05,transparent:!0,opacity:.55,clearcoat:1}),n,"item");c.position.set(fe(-.03,.03),.075+l*.02,fe(-.03,.03)),c.rotation.set(fe(0,3),fe(0,3),0)}let r=O(new ke(.013,.013,.36,12),ee("#34d399",{roughness:.3}),n,"item");r.position.set(.03,.2,0),r.rotation.z=-.18;let o=O(new ke(.094,.084,.07,32,1,!0),ee("#f4f1e6",{roughness:.9,clearcoat:0,side:vt}),n,"item");o.position.y=.03;let a=tt(128,40,(l,c,h)=>{l.fillStyle="#f4f1e6",l.fillRect(0,0,c,h),l.fillStyle="#4d7c0f",l.beginPath(),l.ellipse(c*.5,h*.5,16,8,-.5,0,7),l.fill(),l.font="700 14px 'DM Sans', Arial",l.fillStyle="#365314",l.textAlign="left",l.fillText("matcha",c*.6,h*.62),l.textAlign="right",l.fillText("matcha",c*.4,h*.62)});return o.material=new Be({map:a,roughness:.9,side:vt}),n},boba:()=>{let n=se(null,0,0,0);O(new ke(.088,.07,.22,32),ee("#c08457",{roughness:.3}),n,"item");let e=O(new ke(.098,.078,.27,32,1,!0),De.glass,n,"item");e.position.y=.02,e.castShadow=!1;let t=O(new Hi(.1,32),new Be({color:"#fbcfe8",transparent:!0,opacity:.7,roughness:.1,clearcoat:1}),n,"item");t.rotation.x=-Math.PI/2,t.position.y=.155;let i=ee("#1f1308",{roughness:.15,clearcoat:1});for(let r=0;r<12;r++){let o=r*2.4;O(new Ke(.019,12,10),i,n,"item").position.set(Math.cos(o)*.045*(r%3?1:.4),-.085+Math.floor(r/6)*.03,Math.sin(o)*.045*(r%3?1:.4))}let s=O(new ke(.02,.02,.38,14),ee("#f472b6",{roughness:.3}),n,"item");return s.position.set(.025,.19,0),s.rotation.z=-.16,n},coin:()=>{let n=se(null,0,0,0);n.userData.baseY=.11;let e=tt(256,256,(s,r,o)=>{s.fillStyle="#f5c542",s.fillRect(0,0,r,o),nm(s,r/2,o/2,r*.46)}),t=new Be({map:e,metalness:.9,roughness:.25,clearcoat:.6}),i=O(new ke(.13,.13,.034,48),[De.gold,t,t],n,"item");return i.rotation.x=Math.PI/2,n.userData.sparkle=!0,n},balloon:()=>{let n=se(null),e=10,t=.82,i=t/e,s=Array.from({length:e+1},(y,p)=>new v(-.35*(p/e),i*p,.08*(p/e))),r=s.map(y=>y.clone()),o=s.map(()=>new v),a=!1,l=new Ft().setFromPoints(s),c=new Wl(l,new oo({color:"#e2e8f0"}));n.add(c);let h=se(n),u=O(new Ke(.2,40,28),ee("#fb7185",{roughness:.1,clearcoat:1}),h,"item");u.scale.set(1,1.16,1),u.position.y=.23;let f=O(new Ke(.04,12,10),new tn({color:"#ffffff",transparent:!0,opacity:.6}),h,"item");f.position.set(-.07,.33,.15),f.scale.set(1,1.6,.4),Ec(.035,.05,ee("#e11d48"),h).position.y=0;let d=new v,g=new v;return os(n,(y,p)=>{if(!ri(n)){a=!1;return}if(n.updateWorldMatrix(!0,!1),n.getWorldPosition(d),!a){for(let A=0;A<=e;A++)o[A].copy(s[A]).applyMatrix4(n.matrixWorld),r[A].copy(o[A]);a=!0}let m=Math.min(p||.016,.033);for(let A=1;A<=e;A++){let F=g.copy(o[A]).sub(r[A]).multiplyScalar(.94);r[A].copy(o[A]);let S=A===e?3.2:.6;o[A].add(F),o[A].y+=S*m*m,o[A].x+=Math.sin(y*1.1+A)*12e-5}o[0].copy(d);for(let A=0;A<6;A++)for(let F=0;F<e;F++){let S=o[F],b=o[F+1];g.copy(b).sub(S);let D=g.length()||1e-6,L=(D-i*_t.scale.y)/D;F===0?b.addScaledVector(g,-L):(S.addScaledVector(g,.5*L),b.addScaledVector(g,-.5*L))}let x=ft.worldToLocal(o[e].clone().add(new v(0,.23*_t.scale.y,0))),_=Ro(x,_i,Hn)-.26;if(_<0){let A=x.clone().addScaledVector(Eo(Aa(ln.full),x),-_);o[e].add(ft.localToWorld(A).sub(ft.localToWorld(x.clone())))}ri(Ci)&&[[.23,.27],[0,.07]].forEach(([A,F])=>{let S=Ci.worldToLocal(o[e].clone().add(new v(0,A*_t.scale.y,0))),b=Ro(S,It,zt)-(F+.04)/Math.max(.001,Math.min(mt.scale.x,mt.scale.y,mt.scale.z)*_t.scale.x);if(b<0){let D=V=>Ro(V,It,zt),L=S.clone().addScaledVector(Eo(D,S),-b);o[e].add(Ci.localToWorld(L).sub(Ci.localToWorld(S.clone())))}}),Qc.forEach(A=>{if(!ri(A))return;A.getWorldPosition(g);let F=o[e].clone().add(new v(0,.23*_t.scale.y,0)),S=F.distanceTo(g),b=(.135+.26)*_t.scale.y;S<b&&o[e].add(F.sub(g).multiplyScalar((b-S)/Math.max(S,1e-4)))});let M=new bt().copy(n.matrixWorld).invert(),U=l.attributes.position;for(let A=0;A<=e;A++)g.copy(o[A]).applyMatrix4(M),U.setXYZ(A,g.x,g.y,g.z);U.needsUpdate=!0,l.computeBoundingSphere(),g.copy(o[e]).applyMatrix4(M),h.position.copy(g);let I=o[e].clone().sub(o[e-1]).normalize();h.rotation.z=-Math.atan2(I.x,I.y)*.6,h.rotation.x=Math.atan2(I.z,I.y)*.6}),n},backpack:()=>{let n=se(null),e=ee("#f59e0b",{roughness:.62,sheen:.3}),t=ee("#b45309",{roughness:.6}),i=.6,s=.46,r=.24,o=.47,a=-.312,l=new He(i,s,r,6,.1);l.translate(0,o,a-r/2),ba(l,-1,a,r,.008),O(l,e,n,"item");let c=new He(.42,.24,.09,4,.04);c.translate(0,o-.07,a-r+.015),O(c,t,n,"item");let h=hs(n,.15,{bg:"#78350f",size:.8,roughness:.6});return h.rotation.y=Math.PI,h.position.set(0,o-.06,a-r-.032),Xt([new v(-.22,o+.17,a-r+.01),new v(-.1,o+.215,a-r*.55),new v(.1,o+.215,a-r*.55),new v(.22,o+.17,a-r+.01)],.008,t,n,!1,24),O(new He(.03,.05,.012,2,.005),De.silver,n,"item").position.set(.22,o+.15,a-r+0),O(new An(.06,.016,8,20,Math.PI),t,n,"item").position.set(0,o+s/2-.01,a-r*.45),sf(n,ee("#92400e",{roughness:.7}),o-.16,o+.2),n},cape:()=>Hb("#8b5cf6","#6d28d9"),wings:()=>{let n=se(null),e=new Nn;e.moveTo(0,0),e.bezierCurveTo(.15,.35,.55,.58,.8,.52),e.quadraticCurveTo(.74,.32,.65,.34),e.quadraticCurveTo(.58,.16,.47,.2),e.quadraticCurveTo(.37,.02,.26,.08),e.quadraticCurveTo(.13,-.08,0,0);let t=new Vi(e,{depth:.022,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2});t.translate(0,0,-.011);let i=new Be({color:"#e0f2fe",roughness:.25,sheen:1,sheenColor:new ge("#bae6fd"),clearcoat:.6,iridescence:.7,transmission:.25,thickness:.05}),s=new He(.22,.16,.1,3,.045);s.translate(0,.52,-.36),ba(s,-1,-.312,.1,.006),O(s,ee("#e0f2fe",{roughness:.35,clearcoat:.6}),n,"item");let r=[-1,1].map(o=>{let a=se(n,o*.07,.5,-.41),l=se(a);l.rotation.set(-.62,0,o*.18);let c=O(t,i,l,"item");return c.scale.x=o,a});return os(n,o=>{let a=.28+Math.sin(o*4.2)*.2;r[0].rotation.y=a,r[1].rotation.y=-a}),n},jetpack:()=>{let n=se(null),e=ee("#334155",{roughness:.4,clearcoat:.5}),t=-.312,i=.47,s=new He(.5,.4,.09,4,.04);s.translate(0,i,t-.045),ba(s,-1,t,.09,.006),O(s,e,n,"item");let r=tt(512,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#94a3b8"),h.addColorStop(.5,"#e2e8f0"),h.addColorStop(1,"#94a3b8"),a.fillStyle="#cbd5e1",a.fillRect(0,0,l,c),a.fillStyle="#ef4444",a.fillRect(0,c*.06,l,c*.07),a.fillRect(0,c*.87,l,c*.07),us(a,l*.5,c*.5,c*.46,{fg:"#0f172a",dot:"#16a34a"})}),o=new Be({map:r,metalness:.75,roughness:.28,clearcoat:.6});return[-1,1].forEach(a=>{let l=a*.155,c=t-.09-.075;O(new ke(.105,.105,.36,32),o,n,"item").position.set(l,i+.02,c),am(.105,.1,.105,ee("#ef4444",{roughness:.3,clearcoat:1}),n).position.set(l,i+.2,c),O(new ke(.058,.085,.08,20),e,n,"item").position.set(l,i-.2,c);let h=new it(new rs(.07,.3,16),new tn({color:"#fb923c",transparent:!0,opacity:.85,blending:Oi,depthWrite:!1}));h.rotation.x=Math.PI,h.position.set(l,i-.38,c),n.add(h);let u=new it(new rs(.035,.18,12),new tn({color:"#fde68a",transparent:!0,opacity:.95,blending:Oi,depthWrite:!1}));u.rotation.x=Math.PI,u.position.set(l,i-.33,c),n.add(u),os(h,()=>{let f=.8+Math.random()*.45;h.scale.set(1,f,1),u.scale.set(1,.7+Math.random()*.5,1)})}),sf(n,ee("#1f2937",{roughness:.6}),i-.14,i+.18),n.userData.hover=!0,n},bumbag:()=>{let n=se(null),e=[];for(let l=0;l<16;l++){let c=l/16*Math.PI*2;e.push(new v(Math.sin(c)*.42,.37,Math.cos(c)*.34))}O(br(mi,e,{w:.045,t:.014,off:.01,closed:!0,seg:120}),ee("#1f2937",{roughness:.6}),n,"item");let t=.31,i=new He(.34,.17,.12,4,.055);i.translate(0,.35,t+.06),ba(i,1,t,.12,.012),O(i,ee("#ec4899",{roughness:.5}),n,"item");let s=t+.12+.002;return O(new hi(.27,.008,.008),ee("#9d174d"),n,"item").position.set(0,.395,s-.01),hs(n,.085,{bg:"#ffffff",fg:"#ec4899",dot:"#22c55e",size:.8}).position.set(0,.338,s),O(new He(.02,.035,.008,2,.004),De.silver,n,"item").position.set(.12,.38,s),n},crossbody:()=>{let n=se(null),e=[new v(.3,.8,0),new v(.22,.7,.3),new v(0,.52,.33),new v(-.24,.36,.3),new v(-.42,.3,0),new v(-.24,.38,-.3),new v(.02,.56,-.33),new v(.24,.72,-.28)];O(br(mi,e,{w:.04,t:.012,off:.01,closed:!0,seg:120}),ee("#7c2d12",{roughness:.6}),n,"item").userData.underHead=!0;let t=.27,i=new He(.25,.2,.08,3,.03);i.translate(-.26,.31,t+.04),ba(i,1,t,.08,.012),O(i,ee("#a16207",{roughness:.55}),n,"item");let s=ei(It,zt,-.26,.36-jt)+.012+.08,r=O(new He(.25,.1,.02,3,.008),ee("#854d0e",{roughness:.55}),n,"item");r.position.set(-.26,.37,s),r.rotation.y=-.35;let o=hs(n,.07,{bg:"#fde68a",fg:"#78350f",dot:"#16a34a",size:.8,round:!0});return o.position.set(-.26,.36,s+.012),o.rotation.y=-.35,n},moneysack:()=>{let n=se(null,.85,0,.3),e=[[.001,0],[.12,.01],[.2,.06],[.23,.15],[.2,.25],[.12,.31],[.06,.34],[.08,.38],[.11,.41],[.001,.42]].map(([r,o])=>new j(r,o)),t=tt(256,128,(r,o,a)=>{r.fillStyle="#d6b37a",r.fillRect(0,0,o,a),r.fillStyle="#78350f",r.font=`800 ${a*.5}px 'DM Sans', Arial`,r.textAlign="center",r.textBaseline="middle",r.fillText("\xA3",o*.5,a*.58)});O(new aa(e,36,Math.PI),new Be({map:t,roughness:.9,sheen:.6}),n,"item").scale.set(1,1,.9);let s=O(new An(.065,.015,8,20),ee("#a16207",{roughness:.8}),n,"item");return s.rotation.x=Math.PI/2,s.position.y=.345,n.rotation.set(0,-.6,-.05),n.userData.sparkle=!0,n},round:()=>{let n=se(null),e=ee("#f59e0b",{roughness:.3,metalness:.3});[-1,1].forEach(s=>{O(new An(.125,.02,10,36),e,n,"item").position.set(s*.18,0,.05)});let t=O(new ke(.014,.014,.11,8),e,n,"item");t.rotation.z=Math.PI/2,t.position.set(0,.03,.05);let i=new Be({color:"#fff7ed",transparent:!0,opacity:.12,roughness:0,clearcoat:1});return[-1,1].forEach(s=>{let r=O(new Hi(.115,32),i,n,"item");r.position.set(s*.18,0,.05),r.castShadow=!1}),n},star:()=>{let n=se(null),e=new Nn,t=new Ps;for(let o=0;o<10;o++){let a=o/10*Math.PI*2+Math.PI/2,l=o%2?.075:.16,c=Math.cos(a)*l,h=Math.sin(a)*l;o?e.lineTo(c,h):e.moveTo(c,h);let u=o%2?.045:.105,f=Math.cos(a)*u,d=Math.sin(a)*u;o?t.lineTo(f,d):t.moveTo(f,d)}e.holes.push(t);let i=new Vi(e,{depth:.025,bevelEnabled:!0,bevelThickness:.01,bevelSize:.008,bevelSegments:2}),s=ee("#f472b6",{roughness:.25});[-1,1].forEach(o=>O(i,s,n,"item").position.set(o*.18,0,.03));let r=O(new ke(.014,.014,.1,8),s,n,"item");return r.rotation.z=Math.PI/2,r.position.set(0,.02,.045),n},shades:()=>{let n=se(null),e=new Nn,t=.28,i=.19,s=.07;e.moveTo(-t/2+s,-i/2),e.lineTo(t/2-s,-i/2),e.quadraticCurveTo(t/2,-i/2,t/2,-i/2+s),e.lineTo(t/2,i/2),e.lineTo(-t/2,i/2),e.lineTo(-t/2,-i/2+s),e.quadraticCurveTo(-t/2,-i/2,-t/2+s,-i/2);let r=new Vi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),o=new Be({color:"#0b0f19",roughness:.04,clearcoat:1,transparent:!0,opacity:.9,metalness:.2});return[-1,1].forEach(l=>O(r,o,n,"item").position.set(l*.18,0,.03)),O(new He(.62,.035,.03,2,.012),ee("#111827",{roughness:.3}),n,"item").position.set(0,.095,.05),n},visor:()=>{let n=se(null),e=new Be({color:"#22d3ee",emissive:"#0891b2",emissiveIntensity:.7,roughness:.05,transparent:!0,opacity:.55,clearcoat:1,side:vt,depthWrite:!1}),t=O(zs(1.18,.22,0,.02,_i,Hn,.055,40,6),e,n,"item"),i=O(zs(.92,.18,0,-.016,Ua,Lo,.05,40,6),e,n,"item");t.castShadow=i.castShadow=!1,n.userData.full=t,n.userData.baby=i;let s=new tn({color:"#ecfeff"}),r=new it(zs(.3,.018,-.3,.07,_i,Hn,.062,10,1),s);return n.add(r),n.userData.full2=r,n},tophat:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=ee("#111827",{roughness:.4,clearcoat:.5,side:vt}),i=So(72),s=n.half[1]-.1,r=.5,o=i.map(f=>xr(n,f,s,.03)),a=(f,d)=>o.map(g=>new v(g.x*f,d,g.z*f)),c=[[0,1],[.12,.98],[.55,.965],[.9,.995],[.98,1]].map(([f,d])=>a(d,s+f*r));c.push(a(.985,s+r),a(.7,s+r),a(.3,s+r),a(0,s+r)),O(cs(c),t,e,"item"),O(cs([a(1.012,s+.012),a(.995,s+.1)]),ee("#dc2626",{roughness:.55,side:vt}),e,"item"),O(new He(.085,.06,.02,2,.008),De.gold,e,"item").position.copy(a(1,s+.056)[36]).add(new v(0,0,.012));let u=O(df(a(1,s+.004),i,{w:()=>.13,dy:(f,d)=>(.08*Math.pow(Math.sin(d),2)-.012)*f*f,thick:.024}),t,e,"item");return u.castShadow=!0,e},beret:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=ee("#b91c1c",{roughness:.92,clearcoat:0,sheen:1,sheenColor:new ge("#fecaca"),side:vt}),i=h=>n.half[1]-.115+.045*Math.sin(h),s=Ns(n,{yb:i,yt:h=>i(h)+.045,off:.024,m:3});O(s.geo,t,e,"item");let r=s.rings[s.rings.length-1],o=Math.max(...r.map(h=>h.y)),l=[[1,0],[1.13,.025],[1.23,.06],[1.25,.1],[1.13,.145],[.8,.18],[.42,.198],[0,.205]].map(([h,u],f)=>r.map(d=>new v(d.x*h+.08*(f/7)*h,qt(d.y,o,dt(f/3))+u,d.z*h)));return O(cs(l),t,e,"item"),O(new ke(.018,.028,.06,10),t,e,"item").position.set(.08,o+.225,0),e},party:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=tt(256,256,(c,h,u)=>{c.fillStyle="#f472b6",c.fillRect(0,0,h,u),c.fillStyle="#fde047";for(let d=-h;d<h*2;d+=46)c.save(),c.translate(d,0),c.rotate(.6),c.fillRect(0,-u,20,u*3),c.restore();c.fillStyle="#60a5fa";let f=Fa(5);for(let d=0;d<26;d++)c.beginPath(),c.arc(f()*h,f()*u,5,0,7),c.fill()}),i=Fs(n,Math.PI*.4,.74,0),s=Eo(Aa(n),i),r=se(e);r.position.copy(i).addScaledVector(s,.004),p0(r,s);let o=O(new rs(.17,.42,40,1,!0),new Be({map:t,roughness:.55,clearcoat:.3,side:vt}),r,"item");o.position.y=.21;let a=O(new Ke(.055,18,14),ee("#fde047",{roughness:.95,clearcoat:0,sheen:1}),r,"item");a.position.y=.43;let l=O(new An(.165,.026,10,40),ee("#ffffff",{roughness:.95,clearcoat:0,sheen:1}),r,"item");return l.rotation.x=Math.PI/2,l.position.y=.03,os(a,c=>{a.position.x=Math.sin(c*3)*.008}),e},chef:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=n.screenTop,i=ee("#f8fafc",{roughness:.9,clearcoat:0,sheen:.8,sheenColor:new ge("#ffffff"),side:vt}),s=u=>t+.035-.07*(1-Math.cos(u))/2,r=Ns(n,{yb:s,yt:u=>s(u)+.15,off:.03,m:6});O(r.geo,i,e,"item");let o=r.rings[r.rings.length-1],a=Math.max(...o.map(u=>u.y)),l=r.A,c=[[1,0],[1.1,.05],[1.2,.15],[1.23,.26],[1.15,.36],[.93,.43],[.56,.47],[.22,.485],[0,.49]],h=c.map(([u,f],d)=>o.map((g,y)=>{let p=1+.05*Math.sin(l[y]*9)*Math.sin(Math.PI*d/(c.length-1));return new v(g.x*u*p,qt(g.y,a,Math.min(1,d/2))+f,g.z*u*p)}));return O(cs(h),i,e,"item"),Xt(r.rings[0],.014,ee("#e2e8f0",{roughness:.9}),e,!0,144),e},flowercrown:(n=ln.full)=>{let e=se(null,0,-n.half[1],0),t=So(64),i=t.map(a=>xr(n,a,n.half[1]-.13,.026)),s=ee("#16a34a",{roughness:.7});Xt(i,.02,s,e,!0,128);let r=ee("#22c55e",{roughness:.6});for(let a=2;a<64;a+=5){let l=i[a],c=i[(a+1)%64],h=O(new Ke(1,12,8),r,e,"item");h.position.copy(l).add(new v(0,.012,0)),h.scale.set(.045,.012,.022),h.lookAt(c.clone().add(new v(0,.04,0)))}let o=["#f9a8d4","#fde047","#ffffff","#c4b5fd","#fb7185","#fde047","#f9a8d4","#ffffff","#c4b5fd"];return o.forEach((a,l)=>{let c=i[Math.round(l*64/o.length)%64],h=new v(c.x,0,c.z).normalize().add(new v(0,.75,0)).normalize(),u=se(e);u.position.copy(c).addScaledVector(h,.012),u.quaternion.setFromUnitVectors(new v(0,0,1),h);for(let f=0;f<5;f++){let d=f/5*Math.PI*2,g=O(new Ke(.035,12,10),ee(a,{roughness:.5,sheen:1}),u,"item");g.position.set(Math.cos(d)*.038,Math.sin(d)*.038,0),g.scale.z=.45}O(new Ke(.022,10,8),ee("#f59e0b"),u,"item").position.z=.012}),e},foundershades:()=>{let n=se(null),e=ee("#0b0b0c",{roughness:.25,metalness:.6}),t=new Be({color:"#020403",roughness:.05,clearcoat:1,metalness:.3}),i=new Be({color:"#020403",roughness:.05,clearcoat:1,metalness:.3,emissive:new ge("#ffffff"),emissiveMap:sm.tex,emissiveIntensity:.9});[-1,1].forEach(r=>{let o=O(new ke(1,1,.02,40),t,n,"item");o.rotation.x=Math.PI/2,o.scale.set(.135,1,.085),o.position.set(r*.19,0,.035);let a=O(new Hi(1,40),i,n,"item");a.scale.set(.133,.083,1),a.position.set(r*.19,0,.0455);let l=O(new An(1,.1,10,48),e,n,"item");l.scale.set(.137,.088,.12),l.position.set(r*.19,0,.046)});let s=O(new ke(.008,.008,.12,8),e,n,"item");return s.rotation.z=Math.PI/2,s.position.set(0,.03,.05),n},founder_collar:()=>{let e=ee("#6b4226",{roughness:.34,clearcoat:.55}),t=se(null),i=Ds(.06,{out:.03,from:.55,to:Math.PI*2-.55,n:64});return zn(Xt(i,.06,e,t,!1,96)),[i[0],i[i.length-1]].forEach(s=>{zn(O(new Ke(.06,20,14),e,t,"item")).position.copy(s)}),t},puffer_collar:()=>zn(Xt(Ds(.075,{out:.04}),.075,ee("#0ea5e9",{roughness:.4,clearcoat:.7}),null,!0,120)),medal:()=>{let n=se(null);[-1,1].forEach(i=>{let s=zn(O(new He(.07,.26,.012,2,.004),ee(i<0?"#2563eb":"#dc2626",{roughness:.6}),n,"item"));s.position.set(i*.055,.6,ei(It,zt,i*.055,.6-jt)+.012),s.rotation.z=i*.38});let e=tt(256,256,(i,s,r)=>{let o=i.createRadialGradient(s*.4,r*.35,10,s/2,r/2,s/2);o.addColorStop(0,"#fff3c4"),o.addColorStop(.6,"#f5c542"),o.addColorStop(1,"#b7791f"),i.fillStyle=o,i.fillRect(0,0,s,r),i.fillStyle="#7c4a03",i.font=`800 ${r*.55}px -apple-system, Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.fillText("1",s/2,r*.54)}),t=Sa(O(new ke(.085,.085,.02,40),[De.gold,new Be({map:e,metalness:.8,roughness:.25,clearcoat:.7}),De.gold],n,"item"));return t.rotation.x=Math.PI/2,t.position.set(0,.47,ei(It,zt,0,.47-jt)+.03),n.userData.sparkle=!0,n},pearls:()=>{let n=se(null),e=new Be({color:"#fdf8f2",roughness:.15,clearcoat:1,sheen:1,sheenColor:new ge("#fbcfe8"),iridescence:.4});return Ds(.024,{dip:.15,n:30}).forEach(t=>{let i=Sa(O(new Ke(.024,14,10),e,n,"item"));i.position.copy(t),i.userData.onRing=!0}),n},bandana:()=>{let n=se(null),e=tt(256,256,(c,h,u)=>{c.fillStyle="#dc2626",c.fillRect(0,0,h,u),c.fillStyle="#ffffff";for(let f=12;f<u;f+=32)for(let d=f/32%2*16;d<h;d+=32)c.beginPath(),c.arc(d,f,5,0,7),c.fill();c.strokeStyle="#fff",c.lineWidth=4,c.strokeRect(10,10,h-20,u-20)}),t=new Nn;t.moveTo(-.24,0),t.lineTo(.24,0),t.lineTo(0,-.24),t.closePath();let i=new fa(t,8),s=i.attributes.uv,r=i.attributes.position;for(let c=0;c<r.count;c++){s.setXY(c,r.getX(c)/.48+.5,-r.getY(c)/.24);let h=r.getX(c),u=r.getY(c);r.setZ(c,-.06*(h*h)/.06+.02*(u/-.24))}i.computeVertexNormals();let o=Ds(.03),a=o[o.length/2],l=zn(O(i,new Be({map:e,roughness:.85,side:vt}),n,"item"));return l.position.set(0,a.y-.005,a.z),l.rotation.x=-.18,zn(Xt(o,.03,new Be({map:e,roughness:.85}),n,!0,96)),n},phone:()=>{let n=se(null),e=O(new He(.13,.24,.018,3,.012),ee("#111827",{roughness:.25,clearcoat:1,metalness:.3}),n,"item"),t=document.createElement("canvas");t.width=128,t.height=240;let i=t.getContext("2d"),s=new cr(t);s.colorSpace=Jt;let r=u=>{i.fillStyle="#0b1220",i.fillRect(0,0,128,240),i.fillStyle="#121b2c",i.fillRect(8,14-u%60,112,44),i.fillStyle="#34d399",i.font="700 16px -apple-system, Arial",i.fillText("\xA3128",16,42-u%60),i.strokeStyle="#34d399",i.lineWidth=3,i.beginPath();for(let f=0;f<10;f++)i.lineTo(10+f*12,150-(f*7+Math.sin(f+u*.05)*6)-u%60*.3);i.stroke();for(let f=0;f<4;f++)i.fillStyle="#18233a",i.fillRect(8,168+f*22-u%22,112,16);s.needsUpdate=!0};r(0),n.userData.drawScreen=r;let o=document.createElement("canvas");o.width=192,o.height=130;let a=o.getContext("2d");n.userData.selfie=(u,f)=>{if(u==="flash"){i.fillStyle="#ffffff",i.fillRect(0,0,128,240),s.needsUpdate=!0;return}if((u==="view"||!n.userData.took)&&(qa(a,192,130,{expr:u==="view"?"big":"wink",col:Io(),glow:.9,t:f}),n.userData.took=u!=="view"),i.fillStyle="#0b1220",i.fillRect(0,0,128,240),u==="view"){let d=i.createLinearGradient(0,0,0,240);d.addColorStop(0,"#1e3a5f"),d.addColorStop(1,"#0f172a"),i.fillStyle=d,i.fillRect(0,20,128,170),i.fillStyle="#e2e8f0",mn(i,16,52,96,90,30),i.fill(),i.drawImage(o,22,64,84,57),i.strokeStyle="rgba(255,255,255,0.5)",i.lineWidth=1;for(let g=1;g<3;g++)i.beginPath(),i.moveTo(g*128/3,20),i.lineTo(g*128/3,190),i.stroke(),i.beginPath(),i.moveTo(0,20+g*170/3),i.lineTo(128,20+g*170/3),i.stroke();i.fillStyle="#ffffff",i.beginPath(),i.arc(64,214,14,0,7),i.fill(),i.strokeStyle="#0b1220",i.lineWidth=3,i.beginPath(),i.arc(64,214,10,0,7),i.stroke()}else{i.fillStyle="#111827",i.fillRect(0,0,128,240),i.fillStyle="#f8fafc",mn(i,12,38,104,140,6),i.fill();let d=i.createLinearGradient(0,46,0,136);d.addColorStop(0,"#38bdf8"),d.addColorStop(1,"#a78bfa"),i.fillStyle=d,i.fillRect(20,46,88,90),i.fillStyle="#e2e8f0",mn(i,30,58,68,64,22),i.fill(),i.drawImage(o,34,68,60,41),i.fillStyle="#0f172a",i.font="700 13px -apple-system, Arial",i.textAlign="center",i.fillText("me + my stash",64,160),i.fillStyle="#fb7185",i.font="700 22px -apple-system, Arial",i.fillText("\u2665 1",64,206)}s.needsUpdate=!0};let l=new it(new Tn(.115,.215),new tn({map:s}));l.position.z=-.0095,l.rotation.y=Math.PI,n.add(l),l.userData.part="item";let c=O(new ke(.012,.012,.006,16),ee("#334155",{roughness:.1}),n,"item");return c.rotation.x=Math.PI/2,c.position.set(-.035,.09,.011),hs(n,.05,{size:.9,fg:"#e2e8f0",dot:"#34d399"}).position.set(0,-.01,.0095),n},icecream:()=>{let n=se(null),e=tt(128,128,(a,l,c)=>{a.fillStyle="#d6a061",a.fillRect(0,0,l,c),a.strokeStyle="#a16207",a.lineWidth=4;for(let h=-l;h<l*2;h+=18)a.beginPath(),a.moveTo(h,0),a.lineTo(h+c,c),a.moveTo(h,c),a.lineTo(h+c,0),a.stroke()},{repeat:[2,1]}),t=O(new rs(.055,.18,28,1,!0),new Be({map:e,roughness:.8,side:vt}),n,"item");t.rotation.x=Math.PI,t.position.y=-.03;let i=O(new Ke(.065,28,20),ee("#f9a8d4",{roughness:.6,clearcoat:.3}),n,"item");i.position.y=.085,i.scale.y=.92;let s=O(new Ke(.058,28,20),ee("#a7f3d0",{roughness:.6,clearcoat:.3}),n,"item");s.position.y=.17,s.scale.y=.9;let r=O(new Ke(.02,16,12),ee("#dc2626",{roughness:.15,clearcoat:1}),n,"item");r.position.y=.235;let o=O(new Ke(.014,10,8),ee("#f9a8d4",{roughness:.5}),n,"item");return o.position.set(.05,.05,.02),o.scale.y=1.6,os(o,a=>{let l=a*.25%1;o.position.y=.06-l*.07,o.scale.setScalar(l<.9?1:.001),o.scale.y=l<.9?1.6:.001}),n.userData.scoops=[i,s],n},piggy:()=>{let n=se(null),e=ee("#f9a8d4",{roughness:.3,clearcoat:.8}),t=ee("#db2777",{roughness:.4});O(new Ke(.11,32,24),e,n,"item").scale.set(1,.88,1.3);let s=O(new ke(.04,.045,.03,24),e,n,"item");s.rotation.x=Math.PI/2,s.position.z=.15,[-1,1].forEach(o=>{O(new Ke(.008,8,6),t,n,"item").position.set(o*.014,0,.166);let a=Ec(.03,.05,e,n,12);a.position.set(o*.06,.09,.07),a.rotation.z=-o*.4,[-1,1].forEach(l=>{O(new ke(.02,.018,.04,12),e,n,"item").position.set(o*.06,-.09,l*.07)})}),[-1,1].forEach(o=>{O(new Ke(.01,8,6),ee("#111827"),n,"item").position.set(o*.04,.035,.125)});let r=O(new He(.05,.008,.014,1,.003),ee("#111827"),n,"item");return r.position.y=.097,Xt([new v(0,.01,-.14),new v(.02,.04,-.17),new v(-.01,.06,-.17),new v(.01,.05,-.155)],.006,e,n,!1,20),n.rotation.y=.5,n.scale.setScalar(1.15),n},coffee:()=>{let n=se(null),e=O(new ke(.075,.058,.2,32,1,!0),ee("#f8fafc",{roughness:.75,side:vt}),n,"item"),t=tt(256,64,(o,a,l)=>{o.fillStyle="#92400e",o.fillRect(0,0,a,l),o.fillStyle="#fde68a",o.font="800 30px -apple-system, Arial",o.textAlign="center",o.textBaseline="middle",o.fillText("\u2605 STASH \u2605",a/2,l/2+2)}),i=O(new ke(.073,.066,.075,32,1,!0),new Be({map:t,roughness:.9,side:vt}),n,"item");i.position.y=-.005,i.scale.setScalar(1.015);let s=O(new ke(.08,.08,.025,32),ee("#1f2937",{roughness:.4}),n,"item");s.position.y=.112;let r=O(new ke(.068,.078,.02,32),ee("#334155",{roughness:.4}),n,"item");return r.position.y=.13,O(new ke(.075,.075,.004,32),ee("#3f2a1d"),n,"item").position.y=.098,n.userData.steam=!0,n},receipt:()=>{let n=se(null),e=tt(128,512,(r,o,a)=>{r.fillStyle="#fafaf9",r.fillRect(0,0,o,a),r.fillStyle="#78716c",r.font="700 14px Menlo, monospace",r.fillText("STASH MART",18,26);for(let l=0;l<16;l++)r.fillRect(12,50+l*24,40+Math.random()*30,5),r.fillRect(o-40,50+l*24,26,5);r.fillStyle="#111827",r.font="800 16px Menlo, monospace",r.fillText("TOTAL \xA312",14,a-30)}),t=new Tn(.12,.36,1,24),i=t.attributes.position;for(let r=0;r<i.count;r++){let o=i.getY(r);i.setZ(r,Math.max(0,-o-.05)*Math.max(0,-o-.05)*1.6)}t.computeVertexNormals();let s=O(t,new Be({map:e,roughness:.95,side:vt}),n,"item");return s.position.y=-.17,s.castShadow=!0,n.userData.strip=s,n},guitar:()=>{let n=se(null),e=ee("#c2763a",{roughness:.45,clearcoat:.9}),t=ee("#3f2a1d",{roughness:.5}),i=new Nn;i.absarc(0,-.12,.16,0,Math.PI*2,!1);let s=new Nn;s.absarc(0,.1,.12,0,Math.PI*2,!1);let r=new Vi(i,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),o=new Vi(s,{depth:.07,bevelEnabled:!0,bevelThickness:.01,bevelSize:.01,bevelSegments:2,curveSegments:32}),a=se(n,.2,.36,-.335);a.rotation.x=-.34;let l=se(a);l.rotation.set(0,Math.PI,.66),l.scale.setScalar(1.25),O(r,e,l,"item"),O(o,e,l,"item"),O(new Hi(.045,24),ee("#1c1008"),l,"item").position.set(0,0,.081),O(new He(.09,.02,.012,2,.004),t,l,"item").position.set(0,-.16,.083),hs(l,.07,{bg:"#0f172a",size:.82,round:!0}).position.set(.075,-.2,.0805),O(new He(.05,.42,.03,2,.01),t,l,"item").position.set(0,.42,.05),O(new He(.07,.1,.03,2,.01),t,l,"item").position.set(0,.67,.05);for(let y=0;y<4;y++)O(new ke(.0025,.0025,.62,4),De.silver,l,"item").position.set(-.012+y*.008,.25,.083);let g=ee("#111827",{roughness:.6});return O(br(mi,[new v(.34,.3,-.22),new v(.4,.3,.05),new v(.24,.4,.3),new v(0,.55,.32),new v(-.22,.7,.28),new v(-.3,.8,0),new v(-.22,.72,-.28),new v(-.12,.66,-.31)],{w:.05,t:.014,off:.012}),g,n,"item").userData.underHead=!0,n},skateboard:()=>{let n=se(null),e=tt(1024,256,(a,l,c)=>{let h=a.createLinearGradient(0,0,l,0);h.addColorStop(0,"#22d3ee"),h.addColorStop(.5,"#a78bfa"),h.addColorStop(1,"#f472b6"),a.fillStyle=h,a.fillRect(0,0,l,c),us(a,l*.3,c*.5,c*.78,{fg:"#0f172a",dot:"#fde047"}),a.fillStyle="#0f172a",a.font=`800 ${c*.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`,a.textAlign="left",a.textBaseline="middle",a.fillText("STASH",l*.42,c*.54)}),t=se(n,0,.45,-.37);t.rotation.z=.12;let i=new He(.96,.26,.026,5,.012),s=i.attributes.position;for(let a=0;a<s.count;a++){let l=s.getX(a),c=Math.max(0,Math.abs(l)-.36)/.12;s.setZ(a,s.getZ(a)+c*c*.05)}i.computeVertexNormals();let r=ee("#111827",{roughness:.95,clearcoat:0}),o=ee("#1f2937");return O(i,[o,o,o,o,r,new Be({map:e,roughness:.4,clearcoat:.6})],t,"item"),[-1,1].forEach(a=>{O(new He(.03,.17,.03,2,.008),De.silver,t,"item").position.set(a*.3,0,-.03),[-1,1].forEach(c=>{O(new ke(.032,.032,.032,20),ee("#fde68a",{roughness:.5}),t,"item").position.set(a*.3,c*.095,-.052)})}),sf(n,ee("#111827",{roughness:.6}),.32,.6),n},tote:()=>{let n=se(null),e=tt(256,288,(l,c,h)=>{l.fillStyle="#f5f0e6",l.fillRect(0,0,c,h),l.fillStyle="rgba(0,0,0,0.04)";for(let u=0;u<c;u+=3)l.fillRect(u,0,1,h);us(l,c/2,h*.4,c*.5,{bg:"#0f172a",fg:"#ffffff",dot:"#22c55e"}),l.fillStyle="#0f172a",l.font=`800 ${h*.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`,l.textAlign="center",l.textBaseline="middle",l.fillText("STASH",c/2,h*.8)}),t=ee("#ece4d4",{roughness:.95}),i=new Be({map:e,roughness:.95}),s=O(new He(.26,.29,.06,3,.02),[t,t,t,t,i,i],n,"item");s.position.set(.42,.33,-.37),s.rotation.set(0,.62,.04),s.updateMatrix();let r=new v(-.1,.13,0).applyMatrix4(s.matrix),o=new v(.1,.13,0).applyMatrix4(s.matrix),a=[[.34,.58,-.24],[.3,.66,-.13],[.2,.8,-.02],[.27,.68,-.27],[.35,.58,-.31]].map(([l,c,h])=>wr(mi,new v(l,c,h),.02));return O(br(mi,a,{w:.034,t:.012,off:.012,seg:50}),t,n,"item").userData.underHead=!0,Xt([r,r.clone().lerp(a[0],.5).add(new v(0,.02,0)),a[0]],.012,t,n,!1,12),Xt([o,o.clone().lerp(a[4],.5).add(new v(0,.02,0)),a[4]],.012,t,n,!1,12),n},hearts:()=>{let n=se(null),e=new Nn;e.moveTo(0,-.09),e.bezierCurveTo(-.17,0,-.11,.12,0,.05),e.bezierCurveTo(.11,.12,.17,0,0,-.09);let t=new Ps;t.moveTo(0,-.065),t.bezierCurveTo(-.13,0,-.085,.09,0,.03),t.bezierCurveTo(.085,.09,.13,0,0,-.065),e.holes.push(t);let i=new Vi(e,{depth:.02,bevelEnabled:!0,bevelThickness:.008,bevelSize:.006,bevelSegments:2,curveSegments:18}),s=ee("#ef4444",{roughness:.25}),r=new Nn(t.getPoints(24)),o=new Be({color:"#fb7185",transparent:!0,opacity:.45,roughness:.05,clearcoat:1});[-1,1].forEach(l=>{O(i,s,n,"item").position.set(l*.18,0,.03);let c=O(new fa(r),o,n,"item");c.position.set(l*.18,0,.04),c.castShadow=!1});let a=O(new ke(.012,.012,.12,8),s,n,"item");return a.rotation.z=Math.PI/2,a.position.set(0,.03,.045),n},goggles:()=>{let n=se(null),e=tt(256,64,(o,a,l)=>{let c=o.createLinearGradient(0,0,a,l);c.addColorStop(0,"#f97316"),c.addColorStop(.5,"#facc15"),c.addColorStop(1,"#a855f7"),o.fillStyle=c,o.fillRect(0,0,a,l),o.fillStyle="rgba(255,255,255,0.35)",o.fillRect(a*.1,l*.15,a*.25,l*.12)}),t=ee("#111827",{roughness:.4}),i=new Be({map:e,roughness:.05,metalness:.4,clearcoat:1}),s=ee("#2563eb",{roughness:.7}),r=(o,a,l,c)=>{let h=se(n),u=O(zs(a,.28*a,0,l,o.half,o.r,.045,40,8),t,h,"item"),f=O(zs(a*.9,.2*a,0,l,o.half,o.r,.06,40,8),i,h,"item");return u.castShadow=f.castShadow=!1,Xt(So(72).map(d=>xr(o,d,c,.04)),.035,s,h,!0,144),h};return n.userData.full=r(ln.full,1,.06,.15),n.userData.baby=r(ln.baby,.8,0,.09),n.userData.onHead=!0,n},fitband:()=>{let n=se(null),e=tt(256,32,(r,o,a)=>{r.fillStyle="#1f2937",r.fillRect(0,0,o,a),r.strokeStyle="#374151",r.lineWidth=2;for(let l=0;l<o;l+=6)r.beginPath(),r.moveTo(l,0),r.lineTo(l+3,a),r.stroke()},{repeat:[3,1]}),t=O(new An(.093,.024,12,40),new Be({map:e,roughness:.95,sheen:.6}),n,"item");t.rotation.x=Math.PI/2,t.scale.set(1,1,1.25),O(new He(.075,.032,.05,3,.012),ee("#0b0f19",{roughness:.3,clearcoat:1}),n,"item").position.set(0,0,.11);let s=O(new Tn(.014,.014),Lb("#34d399",2.2),n,"item");return s.position.set(.024,.017,.11),s.rotation.x=-Math.PI/2,os(s,r=>{s.material.emissiveIntensity=1+Math.max(0,Math.sin(r*7.5))*2.5}),n},beads:()=>{let n=se(null),e=["#f472b6","#fde047","#60a5fa","#34d399","#a78bfa","#fb923c"];for(let i=0;i<14;i++){let s=i/14*Math.PI*2;O(new Ke(.022,14,10),ee(e[i%e.length],{roughness:.2,clearcoat:1}),n,"item").position.set(Math.cos(s)*.093,0,Math.sin(s)*.093)}return O(new He(.04,.04,.03,2,.008),ee("#ffffff",{roughness:.3}),n,"item").position.set(0,0,.11),n},sport:()=>gc("#a3e635","#0b1220"),classic:()=>gc("#92400e","#fde68a",!0),smart:()=>gc("#111827","led"),diamond:()=>gc("#e5e7eb","gem")};function gc(n,e,t){let i=se(null),s=O(new An(.095,.026,10,30),ee(n,{roughness:.4,metalness:n==="#e5e7eb"?.9:0}),i,"item");s.rotation.x=Math.PI/2;let r=se(i,0,0,.106);if(e==="led"){let o=O(new He(.1,.1,.03,2,.02),ee("#111827"),r,"item"),a=O(new Tn(.075,.075),De.led,r,"item");a.position.z=.017}else if(e==="gem"){O(new ke(.05,.05,.03,24),De.silver,r,"item").rotation.x=Math.PI/2;let o=O(new ua(.045),new Be({color:"#e0f2fe",roughness:0,metalness:0,clearcoat:1,emissive:"#7dd3fc",emissiveIntensity:.4}),r,"item");o.position.z=.03,i.userData.sparkle=!0}else{let o=O(new ke(.055,.055,.03,28),t?De.gold:ee("#1f2937"),r,"item");o.rotation.x=Math.PI/2;let a=O(new Hi(.045,28),ee(e,{roughness:.3}),r,"item");a.position.z=.016}return i}var Af=n=>n==="baby"?ln.baby:n==="teen"||n==="grown"?ln.pods:ln.full;function eh(n,e,t=kt()){if(n!=="hat")return e;let i=Af(t).key;return e+"@"+(i==="p"&&e!=="headphones"?"f":i)}function yc(n,e){if(!Et.has(n)){let t=e();t.traverse(i=>{(i.userData.soft||i.userData.firm)&&(t.userData.fits=!0)}),Et.set(n,t)}return Et.get(n)}function La(n,e){n.parent!==e&&e.add(n)}var gi={shell:new ge("#eef2f7"),shade:new ge("#c3ccd9")};function Xs(){let n=kt(),e=n==="baby",t=d=>!e||V0.has(d);Et.forEach(d=>{d.visible=!1}),rt.visible=!1,ef.visible=!1;for(let[d]of Wc){let g=G.wear[d];if(!g||!vr[g]||!t(d)||d==="top")continue;let y={hat:em,glasses:Ta,neck:_r,hand:Ut.holdFix,back:a0,bag:l0,watch:pt.wrist}[d],p=d==="hat"?yc(eh(d,g,n),()=>vr[g](Af(n))):yc(g,vr[g]);La(p,g==="visor"||g==="goggles"?tm:y),g==="goggles"&&(p.userData.full.visible=!e,p.userData.baby.visible=e),p.visible=!0,g==="visor"&&(p.userData.full.visible=!e,p.userData.full2.visible=!e,p.userData.baby.visible=e)}let i=t("hand")?G.wear.hand:null,s=i&&Cn[i]||{type:"open"};vn(Ut,s.type,s.r,s),vn(pt,"open"),Ut.fat=0,G._held=i;let r=null,o=!1,a=!e&&Gs[G.wear.top]?G.wear.top:null;if(a){let d=Gs[a];if(rt.material=rm("t:"+a,d,rt.userData.aspect||1),rt.visible=!0,r=d.sleeve,o=!!d.long,ef.material.color.set(d.hem||nh(d.base,"#000000",.3)),ef.visible=!0,a==="hoodie"){let g=yc("hoodie_hood",vr.hoodie_hood);La(g,mt),g.visible=!0}if(d.extra&&vr[d.extra]){let g=yc(d.extra,vr[d.extra]);La(g,mt),g.visible=!0}rt.scale.set(d.puffy?1.08:1.045,d.puffy?1.05:1.035,d.puffy?1.1:1.06)}[l0,a0].forEach(d=>d.scale.set(rt.visible?rt.scale.x*1.01:1,1,rt.visible?rt.scale.z*1.01:1));let l=xf();De.shell.metalness=l.metal?.65:0,De.shell.roughness=l.metal?.25:l.gloss?.3:.42,De.shell.clearcoat=l.gloss?1:.6,De.shell.sheen=l.gloss?.15:.4,gi.shell.set(l.shell),gi.shade.set(l.shade),gi.sleeve=new ge(r||l.shell),gi.fore=new ge(o?r:l.shell),gi.longSleeve=o;let c=!!(a&&Gs[a].leather);h0(De.sleeve,!!r,c),h0(De.fore,o,c);let h=r?1.13:1,u=o?1.1:1;G._armK={k:h,k2:u},[Ut,pt].forEach(d=>{d.upper.scale.set(h,1,h),d.fore.scale.set(u,1,u)}),gi.leg=new ge(l.shade);let f=t("hat")?G.wear.hat:null;G._antennaHidden=!!(f&&G0.has(f)),G._hover=!e&&G.wear.back==="jetpack",Er.visible=f==="foundercap",Vb(),um()}function Vb(){let n=kt(),e=n==="baby";j0.visible=Tf.visible=e,jc.visible=wf.visible=!e,mt.visible=!e,Ef.visible=!e,J0.visible=e,Ut.g.visible=pt.g.visible=!e,Qc.forEach(t=>{t.visible=n==="teen"||n==="grown"}),Uo.visible=!G._antennaHidden&&n!=="kid",e?(wa.scale.y=.45,wa.position.y=.063,bo.position.y=.15,bo.scale.setScalar(.75)):(wa.scale.y=1,wa.position.y=.14,bo.position.y=.3,bo.scale.setScalar(1)),Vs.visible=n==="grown"&&G.life!=="dead",$c.visible=n==="grown"&&!rt.visible,pi.position.y=e?.1:.74,ft.position.y=e?.54:.5,e?(Ta.position.set(0,-.016,.476),Ta.scale.setScalar(.76)):(Ta.position.set(0,.02,.5),Ta.scale.setScalar(1)),za.position.z=e?.8:.85,qi.position.set(e?.2:.27,e?.08:.12,e?.4:.42)}function um(){let n=Wc.map(([e])=>G.wear[e]).filter(Boolean).map(e=>{var t;return(t=Object.values(Xc).flat().find(i=>i.id===e))==null?void 0:t.name}).filter(Boolean);Vn.setAttribute("aria-label",`Stash, ${G.stage}, ${xf().name} shell${n.length?", wearing "+n.join(", "):""}`)}var Fo={glow:Q0,heart:tt(128,128,(n,e)=>{n.fillStyle="#fb7185",n.shadowColor="#fb7185",n.shadowBlur=16,n.beginPath(),n.moveTo(e/2,e*.82),n.bezierCurveTo(e*.1,e*.55,e*.12,e*.18,e/2,e*.34),n.bezierCurveTo(e*.88,e*.18,e*.9,e*.55,e/2,e*.82),n.fill()}),spark:tt(64,64,qc([[0,"rgba(255,255,240,1)"],[.2,"rgba(253,224,71,0.9)"],[.55,"rgba(251,146,60,0.25)"],[1,"rgba(251,146,60,0)"]])),star:tt(128,128,(n,e)=>{let t=n.createRadialGradient(e/2,e/2,0,e/2,e/2,e/2);t.addColorStop(0,"rgba(255,255,255,1)"),t.addColorStop(1,"rgba(255,255,255,0)"),n.fillStyle=t,n.beginPath(),n.moveTo(e/2,0),n.quadraticCurveTo(e*.55,e*.45,e,e/2),n.quadraticCurveTo(e*.55,e*.55,e/2,e),n.quadraticCurveTo(e*.45,e*.55,0,e/2),n.quadraticCurveTo(e*.45,e*.45,e/2,0),n.fill()}),z:tt(128,128,(n,e)=>{n.fillStyle="#cbd5e1",n.font=`600 ${e*.8}px Fredoka, 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.fillText("z",e/2,e/2)}),plus:tt(256,128,(n,e,t)=>{n.font=`800 ${t*.62}px 'DM Sans', sans-serif`,n.textAlign="center",n.textBaseline="middle",n.lineWidth=10,n.strokeStyle="rgba(4,20,14,0.85)",n.strokeText("+10",e/2,t/2),n.fillStyle="#fbbf24",n.fillText("+10",e/2,t/2)})};Fo.drop=tt(64,96,(n,e,t)=>{let i=n.createLinearGradient(0,t*.2,0,t);i.addColorStop(0,"#e0f2fe"),i.addColorStop(1,"#38bdf8"),n.fillStyle=i,n.beginPath(),n.moveTo(e/2,t*.04),n.bezierCurveTo(e*.62,t*.3,e*.94,t*.5,e*.94,t*.68),n.arc(e/2,t*.68,e*.44,0,Math.PI),n.bezierCurveTo(e*.06,t*.5,e*.38,t*.3,e/2,t*.04),n.fill(),n.strokeStyle="rgba(14,116,144,0.55)",n.lineWidth=3,n.stroke(),n.fillStyle="rgba(255,255,255,0.95)",n.beginPath(),n.ellipse(e*.36,t*.66,e*.1,t*.09,-.5,0,7),n.fill()});Fo.note=tt(128,128,(n,e)=>{n.fillStyle="#ffffff",n.beginPath(),n.ellipse(e*.38,e*.72,e*.16,e*.12,-.4,0,7),n.fill(),n.fillRect(e*.5,e*.18,e*.07,e*.55),n.beginPath(),n.moveTo(e*.57,e*.18),n.quadraticCurveTo(e*.85,e*.3,e*.78,e*.48),n.lineTo(e*.57,e*.34),n.fill()});var wo=[];function Rt(n,e,t={}){if(wo.length>170)return;let i=new ar({map:Fo[n],color:t.color||16777215,transparent:!0,depthWrite:!1,blending:t.add?Oi:Ss}),s=new lr(i);s.position.copy(e);let r=t.size||.15;s.scale.set(r*(t.aspect||1),r,1),Tt.add(s),wo.push({s,v:(t.v||new v).clone(),g:t.g??0,life:t.life||1,age:0,size:r,aspect:t.aspect||1,grow:t.grow||0,drag:t.drag||0,wob:t.wob||0,ph:Math.random()*6,align:!!t.align,splash:!!t.splash})}function Gb(n){for(let e=wo.length-1;e>=0;e--){let t=wo[e];if(t.age+=n,t.age>=t.life){Tt.remove(t.s),t.s.material.dispose(),wo.splice(e,1);continue}if(t.v.y-=t.g*n,t.drag&&t.v.multiplyScalar(1-t.drag*n),t.s.position.addScaledVector(t.v,n),t.wob&&(t.s.position.x+=Math.sin(t.age*6+t.ph)*t.wob*n),t.align&&(t.s.material.rotation=Math.atan2(t.v.x,-t.v.y)),t.splash&&t.s.position.y<.015){let r=t.s.position.clone().setY(.02);for(let o=0;o<3;o++)Rt("glow",r,{v:new v(fe(-.25,.25),fe(.25,.5),fe(-.1,.25)),g:3,size:.022,life:.32,color:8246268,add:!0});Tt.remove(t.s),t.s.material.dispose(),wo.splice(e,1);continue}let i=t.age/t.life;t.s.material.opacity=i<.15?i/.15:1-Math.pow((i-.15)/.85,2);let s=t.size*(1+t.grow*t.age);t.s.scale.set(s*t.aspect,s,1)}}var Sc=[],Wb=new ke(.07,.07,.018,28);function th(n,e=1,t=1){for(let i=0;i<e;i++){let s=new it(Wb,De.gold);s.castShadow=!0,s.position.copy(n),Tt.add(s),Sc.push({m:s,v:new v(fe(-.5,.5)*t,fe(2,2.8),fe(.4,.9)),w:new v(fe(4,9),fe(-3,3),fe(-2,2)),age:0,bounced:0})}}function Xb(n){for(let e=Sc.length-1;e>=0;e--){let t=Sc[e];if(t.age+=n,t.v.y-=6.5*n,t.m.position.addScaledVector(t.v,n),t.m.rotation.x+=t.w.x*n,t.m.rotation.y+=t.w.y*n,t.m.position.y<.01&&(t.m.position.y=.01,t.bounced<2?(t.v.y=-t.v.y*.4,t.v.x*=.6,t.v.z*=.6,t.bounced++):(t.v.set(0,0,0),t.w.multiplyScalar(.9))),t.age>2.2){let i=Math.max(0,1-(t.age-2.2)/.5);t.m.scale.setScalar(i),i<=0&&(Tt.remove(t.m),Sc.splice(e,1))}}}var Ma=null,wc=!0,g0=!1;function fm(){if(!wc)return null;if(!Ma)try{Ma=new(window.AudioContext||window.webkitAudioContext)}catch{return null}return Ma.state==="suspended"&&Ma.resume(),Ma}function $e(n,e,t={}){let i=fm();if(!i)return;let s=i.currentTime+(t.delay||0),r=i.createOscillator(),o=i.createGain();r.type=t.type||"sine",r.frequency.setValueAtTime(n,s),t.slide&&r.frequency.exponentialRampToValueAtTime(Math.max(30,n*t.slide),s+e),o.gain.setValueAtTime(1e-4,s),o.gain.exponentialRampToValueAtTime(t.vol||.1,s+(t.attack||.01)),o.gain.exponentialRampToValueAtTime(1e-4,s+e),r.connect(o).connect(i.destination),r.start(s),r.stop(s+e+.05)}var ye={boop(){$e(520,.16,{slide:1.7}),$e(780,.14,{delay:.07,slide:1.35,vol:.08})},coin(){$e(988,.08,{type:"square",vol:.04}),$e(1319,.28,{type:"square",vol:.04,delay:.07})},up(){[523,659,784,1047].forEach((n,e)=>$e(n,.22,{type:"triangle",vol:.09,delay:e*.08}))},sad(){[392,349,311,262].forEach((n,e)=>$e(n,.42,{type:"triangle",vol:.07,delay:e*.3}))},zap(){$e(160,.22,{type:"sawtooth",vol:.035,slide:.45}),$e(900,.06,{type:"square",vol:.025,delay:.05})},bleep(){$e(1200,.08,{type:"square",vol:.035}),$e(1600,.09,{type:"square",vol:.035,delay:.09})},pick(){$e(660,.08,{type:"triangle",vol:.06}),$e(990,.08,{type:"triangle",vol:.05,delay:.05})},off(){$e(440,1,{vol:.09,slide:.12})},boot(){[262,392,523,784].forEach((n,e)=>$e(n,.2,{vol:.08,delay:.2+e*.13}))},charge(){$e(200,1.2,{type:"sawtooth",vol:.03,slide:4.5})},snore(){$e(130,.7,{vol:.05,slide:.8,attack:.2}),$e(96,.9,{type:"sawtooth",vol:.018,slide:.85,attack:.3}),$e(1180,.7,{type:"sine",vol:.012,slide:.62,attack:.2,delay:1.5})},grr(){$e(110,.32,{type:"sawtooth",vol:.05,slide:.8}),$e(140,.22,{type:"sawtooth",vol:.035,delay:.12,slide:.7})},thudStep(){$e(85,.12,{type:"sine",vol:.09,slide:.7})},puff(){[0,.35,.7].forEach(n=>$e(240,.16,{type:"triangle",vol:.035,delay:n,slide:.6}))},thud(){$e(70,.18,{type:"sine",vol:.12,slide:.6})},burp(){$e(120,.26,{type:"sawtooth",vol:.05,slide:.65}),$e(95,.18,{type:"triangle",vol:.05,delay:.1,slide:.8})},chomp(){$e(260,.05,{type:"square",vol:.03}),$e(200,.06,{type:"square",vol:.025,delay:.06})},ding(){$e(1568,.12,{type:"sine",vol:.03}),$e(2093,.16,{type:"sine",vol:.025,delay:.08})},lift(){$e(330,.1,{type:"triangle",vol:.05,slide:1.4})},shutter(){$e(2600,.025,{type:"square",vol:.05}),$e(900,.05,{type:"square",vol:.045,delay:.05,slide:.6})},giggle(){[700,820,700,900].forEach((n,e)=>$e(n,.07,{type:"triangle",vol:.06,delay:e*.075}))},whoosh(){$e(300,.5,{type:"sine",vol:.05,slide:3})},slurp(){$e(520,.07,{type:"triangle",vol:.025,slide:1.4})},ahh(){$e(392,.35,{type:"sine",vol:.05,slide:.8})},beat(){$e(90,.12,{type:"sine",vol:.08}),$e(90,.12,{type:"sine",vol:.06,delay:.18})},yawn(){$e(330,.9,{type:"sine",vol:.05,slide:.55,attack:.25})},note(){$e(bc([523,587,659,784]),.14,{type:"triangle",vol:.04})},step(){$e(140,.05,{type:"sine",vol:.03})},purr(){for(let n=0;n<6;n++)$e(110+n%2*8,.12,{type:"sine",vol:.04,delay:n*.1})}};function dm(){g0||(g0=!0,fm())}var E={t:0,blink:0,nextBlink:2,look:new j,lookTarget:new j,lastPointer:-10,nextWander:1,squint:0,dizzy:0,taps:[],spin:0,bounceY:0,bounceV:0,scale:W0.grown,scaleV:0,crt:0,crtOn:!1,boot:0,charge:0,plant:0,plantWiggle:0,deadAt:-1,lean:0,flicker:1,nextZ:0,nextSpark:0,nextCheer:0,hoverY:0,glitchJit:0,sparkle:0,flash:0,surprise:0,idleFace:null,idleFaceT:0,nextIdle:7,wave:0,paused:!1},y0=["lz","lx","lez","lex","rz","rx","rez","rex"],Ti={lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},_c={},_0="";function pm(n){let e=Vn.getBoundingClientRect(),t=(n.clientX-e.left)/e.width*2-1,i=-((n.clientY-e.top)/e.height)*2+1;E.lookTarget.set(Lt(t*1.2,-1,1),Lt((i-.15)*1.2,-1,1)),E.lastPointer=E.t}var mo={down:{lz:-.38,lx:0,lez:.18,lex:-.1,rz:.38,rx:0,rez:-.18,rex:-.1},wave:{rz:1.32,rx:0,rez:1.3,rex:0,swing:.32},hold:{lz:-.5,lx:-.2,lez:.08,lex:-1.25},holdLow:{lz:-.5,lx:-.08,lez:.08,lex:-.9},cheer:{lz:-2,lx:0,lez:-.4,lex:0,rz:2,rx:0,rez:.4,rex:0,swing:.14},hips:{lz:-.95,lx:.12,lez:1.75,lex:.25,rz:.95,rx:.12,rez:-1.75,rex:.25},worried:{lz:-.25,lx:-.6,lez:.5,lex:-.7,rz:.25,rx:-.6,rez:-.5,rex:-.7},low:{lz:-.36,lx:.06,lez:.14,lex:0,rz:.36,rx:.06,rez:-.14,rex:0},critical:{lz:-.38,lx:0,lez:.16,lex:-.05,rz:.6,rx:.12,rez:-.25,rex:0},dead:{lz:-.4,lx:.12,lez:.12,lex:0,rz:.46,rx:.15,rez:-.06,rex:0}};function mm(n){let e=kt(),t=G.life,i=!!G.wear.hand&&e!=="baby",s=l=>({...mo[l]}),r={...s("down"),lean:0,headZ:0,headX:0},o=t==="dead"||t==="critical"||t==="glitch"||t==="low";if(t==="dead")r={...s("dead"),lean:-.24,headZ:-.1,headX:.34};else if(t==="critical")r={...s("critical"),lean:-.085,headZ:-.06+Math.sin(n*9)*.01,headX:.12};else if(t==="glitch")r={...s("down"),lean:0,headZ:0,headX:.05},Math.random()<.04&&(E.glitchJit=fe(-.06,.06)),r.headZ+=E.glitchJit;else if(t==="low")r={...s("low"),lean:0,headZ:.05*Math.sin(n*.8),headX:.16};else if(G.mood==="cheer"){let l=Math.sin(n*9)*mo.cheer.swing;r={...s("cheer"),lean:0,headZ:Math.sin(n*4.5)*.05,headX:-.06},r.lz-=l,r.lez+=l,r.rz+=l,r.rez-=l}else if(G.mood==="worried")r={...s("worried"),lean:0,headZ:Math.sin(n*13)*.012,headX:.06};else if(G.mood==="angry")r={...s("hips"),lean:0,headZ:Math.sin(n*1.6)*.025,headX:.09};else if(e==="teen"||e==="grown"){let l=mo.wave;r.rz=l.rz,r.rx=l.rx,r.rez=l.rez+Math.sin(n*7.5)*l.swing,r.rex=l.rex}let a=Cn[G.wear.hand]&&Cn[G.wear.hand].type==="cradle";if(i&&Object.assign(r,(t==="low"||t==="critical"||t==="dead")&&!a?mo.holdLow:mo.hold),E.wave>0&&!o){let l=mo.wave;r.rz=l.rz,r.rx=l.rx,r.rez=l.rez+Math.sin(n*15)*(l.swing+.06),r.rex=l.rex}return!o&&(e!=="baby"||Sm.has(R.name))&&mM(r,n),a&&i&&!E.kit&&r.lex>-1.2&&(r.lex=-1.2),r}function gm(n){let e=G.life,t=Io(),i=G.face,s=1;if(E.crt>0&&E.crtOn)return{expr:"critical",col:"#f87171",glow:1,crt:E.crt,t:n};if(E.boot>0)return{expr:"boot",col:t,glow:1,progress:1-E.boot/1.9,t:n};if(E.charge>0)return{expr:"charge",col:"#34d399",glow:1.2,progress:1-E.charge/1.5,t:n};if(e==="dead")return{expr:"off",col:"#334155",glow:0,t:n};if(On&&(e==="ok"||e==="low")){let o=On.to>On.from,a=On.t;return{expr:Zi?o?"surprised":"content":a<1.2?o?"big":"focus":a<3.6?o?"surprised":"cheer":o?"shy":"content",col:t,glow:1.1,blink:0,lx:0,ly:o&&a<1.2&&!Zi?.3:0,t:n}}if(E.dizzy>0)return{expr:"dizzy",col:t,glow:1,t:n};if(e==="critical")return{expr:"critical",col:"#f87171",glow:E.flicker,t:n};if(e==="glitch")return{expr:"glitch",col:"#fbbf24",glow:1,t:Math.floor(n*14)};if(E.squint>0)return{expr:"squint",col:t,glow:1.15,t:n,lx:E.look.x,ly:E.look.y};if(E.surprise>0)return{expr:"surprised",col:t,glow:1.1,t:n,lx:E.look.x,ly:E.look.y};if(R.face&&e==="ok")return{expr:R.face,col:t,glow:1.1,blink:R.face==="sip"||R.face==="content"||R.face==="yawn"?0:E.blink,lx:E.look.x,ly:E.look.y,t:n};if(e==="low")return{expr:"sleepy",col:nh(t,"#0b1220",.45),glow:.5,lx:E.look.x*.4,ly:E.look.y*.4,t:n};G.mood==="worried"?(i="worried",t="#fbbf24"):G.mood==="angry"?(i="angry",t="#fb923c"):G.mood==="cheer"?i="cheer":E.idleFace&&E.idleFaceT>0&&(i=E.idleFace);let r=i==="heart"||i==="star"||i==="sparkle"||i==="matrix"?Math.floor(n*20)/20:n;return{expr:i,col:t,glow:s,blink:E.blink,lx:E.look.x,ly:E.look.y,t:r}}function nh(n,e,t){return"#"+new ge(n).lerp(new ge(e),t).getHexString()}function rf(){let n=G.life;return n==="dead"?"#000000":n==="critical"?"#f87171":n==="glitch"||G.mood==="worried"&&n!=="low"?"#fbbf24":G.mood==="angry"&&n==="ok"?"#fb923c":n==="ok"&&yt.party>.3?nh(Io(),"#"+new ge().setHSL(E.t*.35%1,.9,.6).getHexString(),Math.min(1,yt.party)):Io()}function xn(n,e){let t=new v;ft.getWorldPosition(t);for(let i=0;i<e;i++)Rt(n,t.clone().add(new v(fe(-.7,.7),fe(-.6,.6),fe(.2,.6))),{v:new v(fe(-.6,.6),fe(.2,1.2),fe(0,.5)),size:fe(.08,.2),life:fe(.7,1.3),add:!0,color:n==="star"?16708551:16777215})}function Dc(n,e){let t=G.stage,i=G.life,s=Mc.includes(n.stage)?n.stage:t,r=wb.includes(n.life)?n.life:i,o=["happy","worried","cheer","angry"].includes(n.mood)?n.mood:G.mood;if(G.stage=s,G.life=r,G.mood=r==="dead"?"happy":o,E.crt=0,E.crtOn=!1,e){r==="dead"&&(E.plant=1,E.deadAt=-10),Xs();return}i==="dead"&&r!=="dead"?(E.plant=Math.min(E.plant,.4),E.boot=1.9,ye.boot(),E.scaleV+=1.4,setTimeout(()=>xn("star",14),1900)):r==="dead"&&i!=="dead"?(E.crtOn=!0,E.crt=1e-4,E.deadAt=E.t,ye.off(),setTimeout(()=>ye.sad(),900)):r==="ok"&&i!=="ok"?(E.charge=1.5,ye.charge(),setTimeout(()=>{ye.up(),xn("star",16),Uc(4)},1500)):r!==i&&(r==="low"?ye.snore():r==="glitch"?ye.zap():r==="critical"&&(ye.zap(),setTimeout(()=>ye.zap(),180))),Mc.indexOf(s)>Mc.indexOf(t)&&(E.scaleV+=1.6,xn("star",18),ye.up(),setTimeout(()=>Uc(3),300)),o==="cheer"&&r!=="dead"&&(ye.up(),xn("star",10)),Xs()}function Uc(n){let e=new v;Sf.getWorldPosition(e),kt()==="baby"&&ft.getWorldPosition(e),th(e,n)}function ym(n){let e=new v;ft.getWorldPosition(e);let t=tt(256,128,(i,s,r)=>{i.font=`800 ${r*.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`,i.textAlign="center",i.textBaseline="middle",i.lineWidth=10,i.strokeStyle="rgba(4,20,14,0.85)",i.strokeText(n,s/2,r/2),i.fillStyle="#fbbf24",i.fillText(n,s/2,r/2)});Fo._plus=t,Rt("_plus",e.add(new v(0,.7,.4)),{v:new v(0,.6,0),size:.34,aspect:2,life:1.6})}var R={name:null,t:0,dur:0,rightUpright:0,fired:{},lastBeat:-1},dt=n=>(n=Lt(n,0,1),n*n*(3-2*n));var Mt=(n,e=.18,t=.2)=>n<e?dt(n/e):n>1-t?dt((1-n)/t):1;function of(n,e,t=.36,i=.14){if(n<0)return{k:0,rising:!1,top:!1,n:-1};let s=Math.floor(n/e),r=n/e%1;return{k:r<t?dt(r/t):r<t+i?1:1-dt((r-t-i)/(1-t-i)),rising:r<t,top:r>=t&&r<t+i,n:s}}function Ea(n,e,t,i){let s=Lt((e-t)/(i-t),0,1),r=dt(s/.12),o=Math.sin(s*Math.PI*9)*Math.max(0,1-s*1.6)*r;R.headY=o*.42,n.headZ+=o*.08,n.headX+=.06*r-.12*dt((s-.6)/.3),R.effort=0,R.strain=0,R.face=s<.55?"strain":"phew",R.once("fling",s>.06)&&(as(4,1.5),ye.whoosh()),R.once("fling2",s>.22)&&as(3,1.2),R.once("ahh",s>.6)&&(ye.ahh(),ft.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new v(0,-.2,.62)),{v:new v(0,.25,.25),size:.18,grow:1.8,life:1.1,color:14870768}))}var v0=()=>-.8-.45*yt.round-(G.wear.bag==="bumbag"?.35:0)-(G.wear.top&&Gs[G.wear.top]&&Gs[G.wear.top].puffy?.15:0),x0=n=>{if(!G._held)return n;let e={...n};return["lz","lx","lez","lex"].forEach(t=>delete e[t]),e},We=(n,e,t)=>{for(let i in e)typeof e[i]=="number"&&typeof n[i]=="number"&&(n[i]=qt(n[i],e[i],t))};var Pi={sip:{dur:3.2,pose:(n,e)=>{let t=Mt(n,.22,.22);We(e,{lz:-.14,lx:-1.55,lez:.44,lex:-.5,headX:.18,headZ:.08,lean:.03},t),R.headY=-.42*t,R.item={rz:-.2*t,rx:.12*t},R.face=n>.24&&n<.78?"sip":n>=.78?"content":null,n>.3&&n<.74&&R.beat(.13)&&vM()},end:()=>{xn("star",5),ye.ahh()}},flip:{dur:1.7,pose:(n,e)=>{let t=n<.16?dt(n/.16):n<.24?1-dt((n-.16)/.08):0;We(e,{lex:-1.25+.35*t,lx:-.2+.15*t},1);let i=Lt((n-.22)/.6,0,1);R.item={x:-.35*Math.sin(i*Math.PI),y:Math.sin(i*Math.PI)*.72,rx:i*Math.PI*8},E.lookTarget.set(-.4,.2+Math.sin(i*Math.PI)*.8),E.lastPointer=E.t,R.face=i>0&&i<1?"surprised":n>=.82?"squint":null,R.once("toss",n>.22)&&ye.coin(),R.once("catch",n>.82)&&(ye.coin(),E.bounceV+=.6)}},tug:{dur:1.9,pose:(n,e)=>{let t=Math.sin(n*Math.PI*3)*Mt(n,.1,.25);We(e,{lex:-1.25+.4*t,lx:-.2+.2*t},1),E.lookTarget.set(-.6,.9),E.lastPointer=E.t,R.face="sunny"}},wrist:{dur:2.6,pose:(n,e)=>{let t=Mt(n,.22,.22);if(We(e,{rz:.32,rx:-1.25,rez:-.9,rex:-.55,headX:.12,headZ:-.05},t),R.headY=.36*t,t>.5&&(E.lookTarget.set(.75,-.7),E.lastPointer=E.t),R.face=n>.25&&n<.8?G.wear.watch==="fitband"?"calm":"big":null,R.once("read",n>.35))if(G.wear.watch==="fitband"){let i=new v;pt.wrist.getWorldPosition(i),Rt("heart",i.add(new v(0,.1,.1)),{v:new v(0,.5,0),size:.12,life:1.2}),ym(`${68+Math.floor(Math.random()*14)} bpm`),ye.beat()}else E.flash=.6,ye.bleep()}},stretch:{dur:2.8,pose:(n,e)=>{let t=Mt(n,.3,.3),i=!!G._held,s=G.wear.back?-.08:-.18;We(e,i?{rz:2.2,rx:0,rez:.25,rex:0,headX:s,lean:0}:{lz:-2.2,lx:0,lez:-.25,lex:0,rz:2.2,rx:0,rez:.25,rex:0,headX:s},t),R.face=n>.2&&n<.75?"yawn":null,R.once("yawn",n>.2)&&ye.yawn()}},dance:{dur:4.4,pose:(n,e,t)=>{let i=Mt(n,.1,.12),s=Math.sin(t*9),r=!G._held;We(e,{rz:1.6+s*.5,rx:0,rez:.7-s*.5,rex:0,headZ:s*.12,lean:s*.05},i),r&&We(e,{lz:-1.6+s*.5,lx:0,lez:-.7-s*.5,lex:0},i),R.bob=Math.abs(s)*.06*i,R.sway=Math.sin(t*4.5)*.35*i,R.face="sunny",R.beat(.42)&&(ft.getWorldPosition(Ve),Rt("note",Ve.clone().add(new v(fe(-.6,.6),.4,.3)),{v:new v(fe(-.2,.2),.6,0),size:.16,life:1.4,wob:.6,color:11006928}),ye.note())}},admire:{dur:2.2,pose:(n,e)=>{let t=Mt(n,.35,.2);G._held||We(e,{lz:-.95,lx:0,lez:1.25,lex:.15},t),We(e,{rz:.95,rx:0,rez:-1.25,rex:.15,headX:-.08},t),R.face="squint"}},pet:{dur:1.4,pose:(n,e,t)=>{let i=Mt(n,.15,.3),s=G._held?-1:1;We(e,{headZ:s*(.14+Math.sin(t*11)*.04),headX:.12},i),R.face="content",R.beat(.32)&&(ft.getWorldPosition(Ve),Rt("heart",Ve.clone().add(new v(fe(-.4,.4),.55,.3)),{v:new v(0,.6,.1),size:.12,life:1.1,wob:.4}))}},scroll:{dur:3.4,pose:(n,e)=>{let t=Mt(n,.2,.2);We(e,{lz:-.12,lx:-1.15,lez:.6,lex:-.85,headX:.3,headZ:.04},t),R.headY=-.3*t,R.item={ry:Math.PI*t,rx:-.35*t,rz:.25*t},E.lookTarget.set(-.4,-.7),E.lastPointer=E.t,R.face=n>.2&&n<.62?"big":n>=.62&&n<.85?"squint":null;let i=Et.get("phone");i&&i.userData.drawScreen&&R.beat(.08)&&i.userData.drawScreen(R.t*40),R.once("giggle",n>.62)&&ye.giggle()}},selfie:{dur:4.6,pose:(n,e,t)=>{let i=Mt(n,.14,.16),s=dt((n-.6)/.12);We(e,{lz:-.6,lx:-2.39,lez:.08,lex:-.08,headX:-.1,headZ:-.1,rz:1.2,rx:-.3,rez:1.6,rex:-.25},i*(1-s)),We(e,{lz:-.3,lx:-1.3,lez:.35,lex:-.5,headX:.04,headZ:-.08},i*s),R.headY=-.32*i*(1-s),R.item={rx:-.3*i*(1-s),ry:(-2*(1-s)+Math.PI*s)*i},R.rightUpright=i*(1-s),vn(pt,n>.1&&n<.6?"peace":"open");let r=Et.get("phone");r&&r.userData.selfie&&R.beat(.06)&&r.userData.selfie(n<.5?"view":n<.56?"flash":"photo",t),R.face=n<.16?null:n<.48?"big":n<.6?"wink":n<.9?"heart":null,R.once("shutter",n>.5)&&yM(),R.once("photo",n>.535)&&_M(),R.once("giggle",n>.72)&&ye.giggle()},end:()=>{let n=Et.get("phone");n&&(n.userData.took=!1,n.userData.drawScreen&&n.userData.drawScreen(0))}},munch:{dur:4.4,pose:(n,e)=>{let t=Mt(n,.14,.18),i=n<.64,s=dt((n-.66)/.1)*t;We(e,{rz:.2,rx:-1.66,rez:-.5,rex:-.62,headX:.2,headZ:-.08},t*(i?1:0)),We(e,{rz:.42,rx:v0(),rez:-.7,rex:-.35,headX:.04},s),i&&(e.rex+=Math.sin(R.t*20)*.04*t),R.rightUpright=i?t:0,R.once("grab",n>.13)&&(vn(pt,"pinch",.09,{dy:.035+Math.max(0,pt.fore.scale.x-1)*.07}),Gi.scale.setScalar(1),Gi.visible=!0);let r=Math.floor(R.t/.42);if(n>.24&&i&&R.once("bite"+r,!0)){ye.chomp(),Gi.scale.multiplyScalar(.85),Gi.getWorldPosition(Ve);for(let o=0;o<3;o++)Rt("glow",Ve.clone(),{v:new v(fe(-.3,.3),fe(0,.3),fe(.1,.4)),g:1.6,size:.025,life:.7,color:16096779})}R.once("gone",n>.64)&&(Gi.visible=!1,vn(pt,"open")),R.once("burp",n>.84)&&(ye.burp(),E.puff=1,ft.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new v(0,-.1,.6)),{v:new v(0,.3,.2),size:.16,grow:1.6,life:1,color:14870768})),R.face=n<.2?"big":i?"kawaii":"stuffed"},cleanup:()=>{Gi.visible&&(Gi.visible=!1,vn(pt,"open"))}},flex:{dur:2.4,pose:(n,e)=>{let t=Mt(n,.2,.25);We(e,x0({lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06}),t),R.rightUpright=t,R.face=n>.18&&n<.86?"smirk":null,R.once("pow",n>.32)&&(ye.up(),xn("star",8),E.bounceV+=.6)}},gym:{dur:9.4,pose:(n,e)=>{let t=Mt(n,.07,.1),i=R.t-.75,s=n>.075&&n<.7?1:0;R.once("kit",n>.05)&&yo(!0,"gym");let r=1.2,o=of(i,r),a=of(i-r/2,r),l=dt((n-.38)/.24),c=o.k*s,h=a.k*s,u=dt((n-.7)/.04)*(1-dt((n-.86)/.05)),f=dt((n-.87)/.05)*t,d=1-Math.max(u,f),g=1.62-.16*yt.buff;We(e,{lz:-.48,lx:-.12-.42*c,lez:.14,lex:-.2-g*c,rz:.48,rx:-.12-.42*h,rez:-.14,rex:-.2-g*h,headX:.02-.08*l*Math.max(c,h),headZ:(h-c)*.06},t*d),We(e,{lz:-.5,lx:.12,lez:.1,lex:0,rz:.5,rx:.12,rez:-.1,rex:0},u),We(e,{lz:-1.3,lx:-.25,lez:-1.75,lex:-.2,rz:1.3,rx:-.25,rez:1.75,rex:-.2,headX:-.06},f),R.rightUpright=0,R.freeHands=!0,R.bob=(-.015*(c+h)-.02*l*Math.max(c,h))*t,e.lean+=(h-c)*.04*l;let y=s&&(o.top&&o.n>=0||a.top&&a.n>=0);R.effort=s?.55+.45*l:0,R.strain=y?.4+.6*l:0,s&&i>0&&R.once("L"+o.n,o.top)&&(ye.lift(),o.n>1&&as(1+(l>.5?1:0))),s&&i>0&&R.once("R"+a.n,a.top)&&(ye.lift(),a.n>1&&l>.3&&as(1)),R.once("drop",n>.74)&&(ds.forEach(p=>{p.visible=!1}),ye.thud(),E.bounceV-=.4),n>=.74&&n<.86?Ea(e,n,.74,.86):R.face=n<.075?"calm":s?y?"strain":l>.55?"puff":"focus":"smirk",R.once("pow",n>.9)&&(ye.up(),xn("star",10),E.bounceV+=.7)},cleanup:()=>_o()},bench:{dur:9.6,pose:(n,e)=>{let t=Mt(n,.1,.1);R.once("kit",n>.01)&&yo(!0,"bench"),R.benchPress=n>.14&&n<.79;let i=dt((n-.06)/.08)*(1-dt((n-.8)/.08));yi.visible=i>.92,Object.assign(R,{freeHands:!0,tilt:-.95*i,legTilt:(-.5+.95*i)*t,floorY:Ra,headFree:!0,liftK:t,facing:-.5*t});let s=R.t-1.5,r=of(s,1.45,.34,.16),o=n>.15&&n<.76?1:0,a=o?r.k:0,l=dt((n-.42)/.24),c={lz:-1.05,lx:-.62,lez:0,lex:-.98,rz:1.05,rx:-.62,rez:0,rex:-.98},h={lz:-.3,lx:-1.32,lez:0,lex:-.02,rz:.3,rx:-1.32,rez:0,rex:-.02};R.press=a;let u={};for(let d in c)u[d]=qt(c[d],h[d],a);We(e,{...u,headX:.3,headZ:0,lean:0},i),R.headY=0;let f=o&&r.top&&r.n>=0;R.effort=o?.6+.4*l:0,R.strain=f?.5+.5*l:o&&r.rising?.25:0,R.legKick=o?Math.sin(R.t*9)*.06*l:0,n>=.8&&n<.92?Ea(e,n,.8,.92):R.face=n<.12?null:n<.8?f||r.rising&&a>.45?"strain":l>.5?"puff":"focus":"smirk",o&&s>0&&R.once("rep"+r.n,r.top)&&(ye.lift(),r.n>=1&&as(1+(l>.5?1:0))),R.once("pow",n>.93)&&(ye.up(),xn("star",8),E.bounceV+=.5)},cleanup:()=>_o()},pilates:{dur:11.5,pose:(n,e,t)=>{let i=Mt(n,.08,.1);R.once("kit",n>.01)&&yo(!0,"pilates");let s=0,r=0,o=-.75;if(n<.52){let a=Math.max(0,R.t-.8)*1.45,l=(1-Math.cos(a))/2,c=Math.sin(a)<0;s=qt(.3,-1.3,l)*dt(n/.08),We(e,{lz:-.3,lx:-1.35,lez:.1,lex:-.1,rz:.3,rx:-1.35,rez:-.1,rex:-.1,headX:.22+.12*(1-l)},i),R.face=l>.6?"focus":c&&l<.5?"strain":"focus",R.strain=c&&l<.45?.6:0,R.effort=.6,R.headY=.35*dt(-s)}else if(n<.84){s=-1.15,r=-.7;let a=Math.sin(t*16)*.16;We(e,{lz:-.22,lx:.22+a,lez:.05,lex:0,rz:.22,rx:.22+a,rez:-.05,rex:0,headX:.36},i),R.face=Math.floor(R.t/1.1)%2?"puff":"strain",R.strain=.55,R.effort=1,R.headY=.4,R.beat(.9)&&as(1)}else We(e,{lz:-1.15,rz:1.15,lez:.3,rez:-.3,headX:-.05},i),R.effort=0,R.strain=0,R.headY=0,n<.93?Ea(e,n,.84,.93):R.face="content";Object.assign(R,{freeHands:!0,tilt:s*i,legTilt:(-Math.PI/2-s+r)*i,floorY:.025,headFree:!1,liftK:i,facing:o*i}),R.once("breathe",n>.6)&&ye.puff()},cleanup:()=>_o()},treadmill:{dur:8.6,pose:(n,e,t)=>{let i=Mt(n,.1,.12),s=yt.round;R.once("kit",n>.02)&&yo(!0,"treadmill");let r=Lt(t-(R.lastT??t),0,.1);R.lastT=t;let o=i*(n<.76?1:1-.75*dt((n-.76)/.08));R.step=(R.step||0)+12*(1-.3*s)*r*o;let a=Math.sin(R.step),l=dt((n-.35)/.3);Object.assign(R,{freeHands:!0,facing:1*i,stepAmp:.6*o,tilt:.12*o}),R.runPace=o,R.bob=0,We(e,{lz:-.4,lx:a*.75*o,lez:.15,lex:-1.3,rz:.4,rx:-a*.75*o,rez:-.15,rex:-1.3,headX:.06+.08*l,headZ:a*.04*o},i),Ai.userData.speed=1.6*o,R.effort=n<.8?.5+.5*l:0,R.strain=0,n>=.82&&n<.94?Ea(e,n,.82,.94):R.face=n<.12?null:n<.35?"focus":n<.82?Math.floor(R.t/1.6)%3===2?"puff":"pant":"content";let c=Math.floor(R.step/Math.PI);n>.08&&n<.92&&R.once("s"+c,!0)&&(ye.step(),c%5===4&&n<.8&&as(1+(l>.5?1:0)))},cleanup:()=>{Ai.userData.speed=1.6,_o()}},jacks:{dur:6.4,pose:(n,e)=>{let t=Mt(n,.08,.12),i=xm(R.t),s=i.active;R.once("kit",n>.01)&&yo(!0,"jacks"),R.freeHands=!0;let r=i.spread;We(e,{lz:-.38-1.45*r,lez:.12,lx:0,lex:0,rz:.38+1.45*r,rez:-.12,rx:0,rex:0,headX:-.04*r},t),R.legSpread=r,R.jumpHeight=i.height;let o=dt((n-.3)/.3);i.landing>0&&R.once("land"+i.landing,!0)&&(ye.step(),i.landing%3===0&&as(1+(o>.6?1:0),1.1)),R.effort=s?.5+.5*o:0,n>=.8&&n<.93?Ea(e,n,.8,.93):R.face=n<.3?"kawaii":n<.55?"focus":n<.8?"pant":"content"},cleanup:()=>_o()},belly:{dur:2.6,pose:(n,e,t)=>{let i=Mt(n,.2,.25),s=!!G._held,r=v0();We(e,{rz:.42,rx:r,rez:-.7+Math.sin(t*9)*.1,rex:-.35,headX:.12},i),s||We(e,{lz:-.42,lx:r,lez:.7-Math.sin(t*9)*.1,lex:-.35},i),R.face=n>.15&&n<.85?"stuffed":null,R.once("burp",n>.6)&&Math.random()<.6&&ye.burp()}},stomp:{dur:1.8,pose:(n,e,t)=>{let i=Mt(n,.1,.25);We(e,x0({lz:-.66,lx:.08,lez:.32,lex:-.12,rz:.66,rx:.08,rez:-.32,rex:-.12,headX:.12,headZ:Math.sin(t*14)*.05}),i),R.face="angry",R.once("hop",n>.12)&&(E.bounceV+=1.2),R.once("thud",n>.42)&&(ye.thud(),ye.grr(),ft.getWorldPosition(Ve),[-1,1].forEach(s=>{for(let r=0;r<3;r++)Rt("glow",Ve.clone().add(new v(s*.62,.3,0)),{v:new v(s*fe(.2,.5),fe(.4,.8),0),size:.13,grow:1.5,life:1,color:14870768})}))}},buzz:{dur:1.8,pose:(n,e,t)=>{let i=Mt(n,.1,.2);We(e,{headZ:Math.sin(t*38)*.06,headX:-.04},i),_t.position.x+=Math.sin(t*70)*.012*i,E.lookTarget.set(Math.sin(t*9)*.8,.1),E.lastPointer=E.t,R.face="buzzed",R.once("zip",n>.1)&&$e(880,.25,{type:"square",vol:.025,slide:1.6})}},swat:{dur:1.6,pose:(n,e)=>{let t=Mt(n,.15,.3),i=Math.sin(Lt(n/.5,0,1)*Math.PI);if(We(e,{rz:1.5+i*.4,rx:-.3,rez:.5+i*.8,rex:0,headZ:-.06},t),R.face=n<.4?"worried":"squint",R.once("hit",n>.3)){let s=vm.find(r=>r.s.visible);s&&(s.pop=1.4,ye.ding(),Rt("spark",s.s.position.clone(),{size:.12,life:.4,add:!0}))}}},lick:{dur:3,pose:(n,e,t)=>{let i=Mt(n,.22,.22);We(e,{lz:-.14,lx:-1.56,lez:.44,lex:-.52,headX:.16,headZ:.06},i),R.headY=-.4*i,R.item={rz:-.3*i},R.face=n>.24&&n<.8?"tongue":n>=.8?"content":null;let s=Et.get("icecream");s&&s.userData.scoops.forEach((r,o)=>{r.scale.x=r.scale.z=1+Math.max(0,Math.sin(t*9+o))*.06*i}),n>.3&&n<.76&&R.beat(.35)&&ye.slurp()}},shake:{dur:2,pose:(n,e,t)=>{let i=Mt(n,.15,.25),s=Math.sin(t*28)*i;if(We(e,{lez:.08+.25*s,lex:-1.1+.12*s,lx:-.35,headZ:-.12*i},1),R.item={rz:.3*s},E.lookTarget.set(-.5,-.3),E.lastPointer=E.t,R.face=n>.15&&n<.7?"big":n>=.7?"money":null,n>.15&&n<.7&&R.beat(.11)&&ye.coin(),R.once("pop",n>.72)){let r=Et.get("piggy");r&&(r.getWorldPosition(Ve),th(Ve.clone().add(new v(0,.1,0)),1,.5))}}},read:{dur:3.4,pose:(n,e)=>{let t=Mt(n,.2,.2);We(e,{lz:-.2,lx:-1.2,lez:.5,lex:-.7,headX:.25},t),R.headY=-.25*t,R.item={rx:-.25*t};let i=Et.get("receipt");i&&(i.userData.strip.scale.y=1+.6*dt((n-.1)/.4)*t),E.lookTarget.set(-.35+Math.sin(n*30)*.12,-.7+n*.3),E.lastPointer=E.t,R.face=n>.2&&n<.55?"big":n>=.55&&n<.72?"surprised":n>=.72?"content":null}},sit:{dur:7,pose:(n,e,t)=>{let i=Mt(n,.14,.14);R.bob=-.17*i,R.legX=-1.35*i,We(e,{lez:.3,lex:-.2,rez:-.3,rex:-.2},G._held?0:i),We(e,{lz:G._held?e.lz:-.62,rz:.62,lean:Math.sin(t*.9)*.03,headX:.04+Math.sin(t*.5)*.04},i),R.face=n>.2&&n<.85?"calm":null,R.once("plop",n>.13)&&(ye.step(),E.bounceV+=.3)}},nod:{dur:3.4,pose:(n,e)=>{let t=dt(n/.7)*(n<.72?1:0),i=n>=.72?Mt((n-.72)/.28,.1,.5):0,s=!!G._held,r=s&&Cn[G._held]&&Cn[G._held].type==="cradle";We(e,{headX:(r?.2:s?.34:.45)*t-.12*i,headZ:.12*t,lean:.04*t},1),s&&!r&&We(e,{lz:-.66,lx:.08,lez:.1,lex:-.55},t),R.face=n<.72?"sleepy":"surprised",R.once("jolt",n>.72)&&(E.bounceV+=1,ye.bleep()),n<.7&&R.beat(1.1)&&(ft.getWorldPosition(Ve),Rt("z",Ve.clone().add(new v(.55,.45,.1)),{v:new v(.12,.35,0),size:.16,life:1.8,grow:.4,wob:.3}))}},hello:{dur:1.8,pose:(n,e,t)=>{let i=Mt(n,.15,.25);We(e,{rz:1.4,rx:0,rez:1.25+Math.sin(t*16)*.35,rex:0,headZ:-.08},i),R.face="sunny",R.once("hop",n>.1)&&(E.bounceV+=1.3,ye.boop())}},walk:{dur:6,pose:(n,e,t)=>{let i=yt.round,s=yt.jitter,r=yt.buff,o=Mt(n,.1,.14),a=i>.45&&n>.42&&n<.6,l=i>.45?(n<.42?n:n<.6?.42:n-.18)/.82:n,c=Math.sin(l*Math.PI*2)*.5*(1-.3*i),h=Math.cos(l*Math.PI*2),u=10*(1-.42*i)*(1+.55*s);R.walkX=c*o,R.facing=a?0:Math.atan2(h,.35)*.9*o*(h===0?0:1);let f=Lt(t-(R.lastT??t),0,.1);R.lastT=t,a||(R.step=(R.step||0)+u*f);let d=R.step,g=a?0:(.42*(1-.38*i)+.08*r)*o;R.stepAmp=g;let y=Math.sin(d);e.lean+=y*(.035+.13*i)*o*(a?0:1),R.bob=-Math.abs(y)*(.012+.04*i)*o*(a?0:1)+(s>.3?Math.abs(Math.sin(d*2))*.02*s*o:0);let p=.32*i;We(e,{lz:-.38-p+y*.25*(1-.5*i),rz:.38+p+y*.25*(1-.5*i)},G._held?0:o),G._held||We(e,{lx:y*(.45+.2*r)*(1-.4*i)},o),We(e,{rx:-y*(.45+.2*r)*(1-.4*i),headX:-.07*r+.08*i},o),a?(We(e,{headX:.18,rz:.42,rx:-.75,rez:-.7,rex:-.35},o),R.face="pant",R.once("puff",!0)&&(ye.puff(),as())):R.face=s>.5?"buzzed":r>.5?"smirk":null;let m=Math.floor(d/Math.PI);!a&&R.once("step"+m,!0)&&(i>.35?ye.thudStep():ye.step(),i>.5&&(E.bounceV-=.15))}}};G.body={round:0,jitter:0,bags:0,pings:0,party:0,buff:0};var yt={round:0,jitter:0,party:0,buff:0},On=null;function qb(n){if((On==null?void 0:On.id)===n.id)return;ms(!0),zo("all");let e=Lt(Number(n.from)||0,0,1),t=Lt(Number(n.to)||0,0,1);yt.round=e,G.body.round=t,On={id:n.id,from:e,to:t,t:0},E.nextIdle=8}function Yb(n){if(!On)return!1;let e=On;e.t+=n;let t=Lt((e.t-1.2)/2.4,0,1);return yt.round=Zi?e.t<1.2?e.from:e.to:qt(e.from,e.to,t*t*(3-2*t)),e.t>=4.2&&(yt.round=e.to,On=null,Gn("sizeComplete",{id:e.id})),!0}function ka(n,e){if(!n||typeof n!="object")return;let t=(i,s=1)=>typeof i=="number"&&Number.isFinite(i)?Lt(i,0,s):0;G.body={round:t(n.round),jitter:t(n.jitter),bags:Math.round(t(n.bags,3)),pings:Math.round(t(n.pings,5)),party:t(n.party),buff:t(n.buff)},e&&Object.assign(yt,{round:G.body.round,jitter:G.body.jitter,party:G.body.party,buff:G.body.buff})}var Zb=se(Tt),Jb=[[.62,.58,-.45],[-.6,.66,.4],[.94,-.14,-.9]],Kb=Jb.map(([n,e,t],i)=>{let s=se(Zb,n,0,e);s.rotation.y=t;let r=["#f472b6","#fbbf24","#60a5fa"][i],o=ee(r,{roughness:.85,clearcoat:0}),a=O(new He(.22,.26,.11,2,.012),o,s,"item");a.position.y=.13;let l=O(new He(.225,.03,.115,2,.008),ee(nh(r,"#000000",.18),{roughness:.8}),s,"item");return l.position.y=.25,O(new An(.055,.008,6,20,Math.PI),ee("#f8fafc",{roughness:.9}),s,"item").position.set(0,.26,0),hs(s,.1,{bg:"#ffffff",fg:r,dot:"#22c55e",size:.78}).position.set(0,.13,.0565),s.scale.setScalar(.001),s.visible=!1,s}),$b=tt(128,128,(n,e)=>{n.fillStyle="#ef4444",n.beginPath(),n.arc(e/2,e/2,e*.42,0,7),n.fill(),n.fillStyle="#ffffff",n.beginPath(),n.moveTo(e*.32,e*.62),n.quadraticCurveTo(e*.32,e*.3,e/2,e*.3),n.quadraticCurveTo(e*.68,e*.3,e*.68,e*.62),n.lineTo(e*.74,e*.68),n.lineTo(e*.26,e*.68),n.closePath(),n.fill(),n.beginPath(),n.arc(e/2,e*.74,e*.06,0,7),n.fill()}),Rf=se(mt,0,.36,ei(It,zt,0,.36-jt)-.004);Rf.visible=!1;var _m=O(new Ke(.024,16,12),De.shade,Rf,"body");_m.scale.set(1,1.3,.35);var vm=Array.from({length:5},(n,e)=>{let t=new lr(new ar({map:$b,transparent:!0,depthWrite:!1}));return t.userData.noHit=!0,t.scale.setScalar(.001),t.visible=!1,Tt.add(t),{s:t,pop:0,k:0,ph:e*1.7}});function jb(){let n=se(null),e=ee("#334155",{roughness:.35,metalness:.6});return O(new ke(.018,.018,.29,12),De.silver,n,"item"),[-1,1].forEach(t=>{let i=O(new ke(.056,.056,.04,24),e,n,"item");i.position.y=t*.132}),n.visible=!1,n}var ds=[Ut,pt].map(n=>{let e=jb();return e.rotation.x=Math.PI/2,n.holdFix.add(e),e}),Ws=(()=>{let n=se(null);return n.visible=!1,n})();em.add(Ws);var b0="";function M0(n){let e=Af(kt());if(n&&b0!==e.key){Ws.clear();let t=Ns(e,{yb:()=>e.screenTop+.02,yt:()=>e.screenTop+.1,off:.03,m:4}),i=O(t.geo,ee("#ef4444",{roughness:.9,clearcoat:0,side:vt}),Ws,"item");i.position.y=-e.half[1],b0=e.key}Ws.visible=n}var Gi=(()=>{let n=se(null),e=ee("#f59e0b",{roughness:.55}),t=O(new ke(.068,.062,.03,24),e,n,"item");t.position.y=-.04;let i=O(new ke(.072,.072,.026,24),ee("#78350f",{roughness:.8}),n,"item");i.position.y=-.013;let s=O(new hi(.11,.006,.11),ee("#facc15",{roughness:.5}),n,"item");s.position.y=.003,s.rotation.y=.4;let r=O(new ke(.076,.07,.008,18),ee("#22c55e",{roughness:.6}),n,"item");r.position.y=.011;let o=am(.07,.05,.07,e,n);o.position.y=.015;for(let a=0;a<7;a++){let l=a/7*Math.PI*2,c=O(new Ke(.005,6,4),ee("#fef3c7"),n,"item");c.position.set(Math.cos(l)*.035,.055,Math.sin(l)*.035),c.scale.set(1.6,.6,1)}return n.visible=!1,pt.holdFix.add(n),n})();function xm(n){let s=Lt(n-.48,0,4.4),r=Math.min(9,Math.floor(s/.44)),o=(s-r*.44)/.44,a=Lt((o-.2)/.8,0,1),c=r%2===0?dt(a):1-dt(a);return{active:n>=.48&&n<.48+.44*10,spread:c,height:.24*4*a*(1-a),landing:Math.min(10,Math.floor(s/.44))}}var vc=new v;function Ao(n,e=-9,t=3){n.updateWorldMatrix(!0,!1);let i=n.geometry.attributes.position,s=9;for(let r=0;r<i.count;r+=t)i.getY(r)<e||(vc.fromBufferAttribute(i,r).applyMatrix4(n.matrixWorld),_t.worldToLocal(vc),vc.y<s&&(s=vc.y));return s}function Qb(n,e,t){let i=mt.scale.y,s=mt.scale.z,r=Math.cos(n),o=Math.sin(n),a=zt*Math.min(i,s),l=It[1]*i,c=It[2]*s,h=Ri+(jt*i-Ri)*r-((l-a)*Math.abs(r)+(c-a)*Math.abs(o)+a),u=n+pi.rotation.x,f=Math.cos(u),d=Math.sin(u),g=pi.position.y-Ri,p=Ri+g*r+ft.position.y*f-((_i[1]-Hn)*Math.abs(f)+(_i[2]-Hn)*Math.abs(d)+Hn);return t?Math.max(e-h,.01-p):e-Math.min(h,p)}var Ar=se(_t),Ra=.17,bm=ee("#111827",{roughness:.7}),pf=ee("#334155",{roughness:.4,metalness:.5}),ih=(()=>{let n=se(Ar,0,0,-.24);return O(new He(.5,.07,.56,3,.03),bm,n,"item").position.set(0,Ra-.035,-.24),[[-.16,-.02],[.16,-.02],[-.16,-.46],[.16,-.46]].forEach(([s,r])=>{O(new ke(.02,.02,Ra-.07,10),pf,n,"item").position.set(s,(Ra-.07)/2,r)}),O(new He(.46,.03,.06,2,.012),pf,n,"item").position.set(0,.015,-.46),hs(n,.06,{bg:"#22c55e",size:.8}).position.set(0,Ra-.035,.041),n.visible=!1,n})(),Ba=(()=>{let n=se(_n),e=O(new He(.5,.48,.07,3,.03),bm,n,"item");return e.position.z=-.035,O(new ke(.018,.018,.4,10),pf,n,"item").position.set(0,-.06,-.09),n.visible=!1,n})(),yi=(()=>{let n=se(_n),e=ee("#1f2937",{roughness:.35,metalness:.6}),t=O(new ke(.016,.016,1,12),De.silver,n,"item");t.rotation.z=Math.PI/2;let i=[-1,1].map(s=>{let r=se(n);return[0,.05].forEach((o,a)=>{let l=O(new ke(a?.11:.15,a?.11:.15,.04,28),e,r,"item");l.rotation.z=Math.PI/2,l.position.x=s*o}),r});return n.userData.fit=s=>{n.userData.halfGrip=s,t.scale.y=s*2+.5,i[0].position.x=-s-.14,i[1].position.x=s+.14},n.visible=!1,n})(),sh=(()=>{let n=se(Ar);O(new He(1,.025,2.1,2,.012),ee("#a78bfa",{roughness:.9,clearcoat:0}),n,"item").position.set(0,.0125,-.55);let t=hs(n,.16,{fg:"#ffffff",dot:"#22c55e",size:.85});return t.rotation.x=-Math.PI/2,t.position.set(0,.026,.38),n.visible=!1,n})(),Ai=(()=>{let n=se(Ar),e=ee("#334155",{roughness:.4,metalness:.4}),t=tt(64,256,(l,c,h)=>{l.fillStyle="#111827",l.fillRect(0,0,c,h),l.fillStyle="#1f2937";for(let u=0;u<h;u+=16)l.fillRect(0,u,c,6)},{repeat:[1,4]});O(new He(.86,.1,1.5,3,.04),e,n,"item").position.set(0,.05,.05);let s=O(new Tn(.7,1.4),new fi({map:t,roughness:.9}),n,"item");s.rotation.x=-Math.PI/2,s.position.set(0,.102,.05),[-1,1].forEach(l=>{Xt([new v(l*.4,.1,.66),new v(l*.43,.75,.74),new v(l*.86,.78,.5),new v(l*.88,.78,.15)],.022,De.silver,n,!1,30)});let r=tt(256,128,(l,c,h)=>{l.fillStyle="#0b1220",l.fillRect(0,0,c,h),us(l,46,h/2,64,{}),l.fillStyle="#34d399",l.font="700 40px -apple-system, Arial",l.fillText("2.4 km",92,64),l.fillStyle="#94a3b8",l.font="600 24px -apple-system, Arial",l.fillText("keep going!",92,98)}),o=O(new He(.5,.2,.08,3,.03),e,n,"item");o.position.set(0,.62,.8),o.rotation.x=.5;let a=new it(new Tn(.42,.16),new tn({map:r}));return a.position.set(0,.62+.02,.8-.048),a.rotation.set(.5,Math.PI,0),a.userData.part="item",n.add(a),os(n,(l,c)=>{n.visible&&(t.offset.y-=(c||.016)*(n.userData.speed??1.6))}),n.userData.base=new v(1.32,1,1.12),n.scale.copy(n.userData.base),n.userData.beltY=.102,n.visible=!1,n})();Ws.name="sweatband";Gi.name="burger";ih.name="bench";Ba.name="backrest";yi.name="barbell";sh.name="mat";Ai.name="treadmill";ds.forEach((n,e)=>{n.name="dumbbell"+e});var qs={gym:[],bench:[ih,Ba,yi],pilates:[sh],treadmill:[Ai],jacks:[]},eM=23,Cf=6,tM=22,To=3.6,Mm=null,Pf=()=>Mm??new Date().getHours(),E0=(n=Pf())=>n>=eM||n<Cf,nM=(n=Pf())=>n>=tM||n<Cf;function S0(n,e=n.getHours()){let t=new Date(n.getFullYear(),n.getMonth(),n.getDate()-(e<Cf?1:0));return`${t.getFullYear()}-${t.getMonth()+1}-${t.getDate()}`}var ps=null,Em=()=>ps!==null&&S0(new Date(ps))===S0(new Date,Pf());function iM(){ps=Date.now()}var Sm=new Set(["sleep","wake","morning"]),No=()=>Sm.has(R.name),Ha=()=>R.name==="sleep",Tr=.3,w0=.16,Va=-.8,rh=.3,si=(()=>{let n=se(Ar),e=ee("#8b5e3c",{roughness:.55,clearcoat:.3}),t=ee("#6f4a2f",{roughness:.6,clearcoat:.2}),i=ee("#f1f5f9",{roughness:.85,clearcoat:0});O(new He(1.9,.16,2.7,3,.05),e,n,"bed").position.set(0,.11,-.2),O(new He(1.8,.13,2.6,4,.06),i,n,"bed").position.set(0,Tr-.065,-.2),O(new He(1.95,1.25,.12,4,.06),e,n,"bed").position.set(0,.62,-1.56),O(new He(1.6,.8,.04,3,.03),t,n,"bed").position.set(0,.74,-1.49),O(new He(1.95,.42,.1,3,.04),e,n,"bed").position.set(0,.21,1.17);let c=tt(256,128,(y,p,m)=>{y.fillStyle="#f8fafc",y.fillRect(0,0,p,m),y.fillStyle="#dbeafe";for(let x=0;x<p;x+=28)y.fillRect(x,0,9,m)}),h=O(new He(1.35,w0,.72,4,.075),new Be({map:c,roughness:.9,sheen:.6,sheenColor:new ge("#ffffff")}),n,"bed");h.position.set(0,Tr+w0/2-.02,-1.05);let u=tt(256,256,(y,p,m)=>{y.fillStyle="#4f62d6",y.fillRect(0,0,p,m),y.fillStyle="#ffd66b",[[40,50,9],[150,30,7],[210,120,10],[90,150,8],[30,220,7],[170,210,9]].forEach(([x,_,M])=>Ob(y,x,_,M,M*.45)),y.fillStyle="#fef3c7",y.beginPath(),y.arc(120,95,14,0,7),y.fill(),y.fillStyle="#4f62d6",y.beginPath(),y.arc(128,90,12,0,7),y.fill(),y.strokeStyle="rgba(30,41,120,0.45)",y.lineWidth=3,y.setLineDash([8,8]),y.strokeRect(6,6,p-12,m-12)},{repeat:[2,2]}),f=new Be({map:u,roughness:.92,sheen:.5,sheenColor:new ge("#c7d2fe")});O(new He(1.94,.24,1.62,4,.08),f,n,"bed").position.set(0,Tr-.06,.38);let g=O(new Ke(1,40,24,0,Math.PI*2,0,Math.PI/2),f,n,"bed");return n.userData={legs:g,pillow:h,pop:1},n.visible=!1,n})(),Xi=(()=>{let n=se(_n),e=si.userData.legs.material,t=O(new Ke(1,40,24),e,n,"bed"),i=O(new Ke(1,40,16),ee("#f1f5f9",{roughness:.85,clearcoat:0}),n,"bed");return n.userData={wrap:t,fold:i},n.visible=!1,n})();si.name="bed";Xi.name="duvet";var gn=(()=>{let n=se(tm),e=tt(512,160,(r,o,a)=>{let l=r.createLinearGradient(0,0,0,a);l.addColorStop(0,"#c4b5fd"),l.addColorStop(1,"#a78bfa"),r.fillStyle=l,r.fillRect(0,0,o,a),r.strokeStyle="rgba(255,255,255,0.55)",r.lineWidth=6,r.setLineDash([14,10]),r.strokeRect(10,10,o-20,a-20),r.setLineDash([]),r.strokeStyle="#4c1d95",r.lineCap="round",r.lineWidth=12,[o*.3,o*.7].forEach(c=>{r.beginPath(),r.moveTo(c-62,a*.44),r.quadraticCurveTo(c,a*.78,c+62,a*.44),r.stroke(),r.lineWidth=8,[-40,0,40].forEach(h=>{r.beginPath(),r.moveTo(c+h,a*.66+(h?-4:0)),r.lineTo(c+h*1.3,a*.84),r.stroke()}),r.lineWidth=12}),r.fillStyle="rgba(255,255,255,0.28)",r.beginPath(),r.ellipse(o*.22,a*.22,o*.12,a*.07,-.1,0,7),r.fill()}),t=new Be({map:e,roughness:.35,sheen:1,sheenColor:new ge("#ede9fe"),clearcoat:.4}),i=O(zs(1.02,.32,0,.06,_i,Hn,.03,40,8),t,n,"item");i.castShadow=!1;let s=So(72).map(r=>xr(ln.full,r,.13,.028));return n.userData.strap=Xt(s,.03,ee("#8b5cf6",{roughness:.6}),n,!0,144),n.visible=!1,n})();gn.name="sleepMask";var If=.07;function Nc(n){if(n){_o();let e=G._held&&Et.get(G._held);e&&(e.visible=!1),["hat","glasses","back","bag"].forEach(t=>{let i=G.wear[t],s=i&&Et.get(t==="hat"?eh(t,i):i);s&&(s.visible=!1)}),G._hover=!1,Er.visible=!1,si.visible=!0,Xi.visible=kt()!=="baby",gn.visible=!0,gn.position.set(0,0,0),gn.rotation.set(0,0,0),gn.scale.setScalar(kt()==="baby"?.86:1),gn.userData.strap.visible=kt()!=="baby",kt()==="baby"&&gn.position.set(0,-.05,If),vn(Ut,"open"),vn(pt,"open")}else si.visible=!1,Xi.visible=!1,gn.visible=!1,Xs();um(),n&&Vn.setAttribute("aria-label",`${Vn.getAttribute("aria-label")}, asleep. Tap Stash to wake it up`)}Pi.sleep={dur:1/0,pose:(n,e,t)=>{let i=dt(R.t/1.4),s=kt()==="baby";R.once("bed",!0)&&Nc(!0);let r=s?0:Va;We(e,{lz:-.18,lx:-.62,lez:.95,lex:-.95,rz:.18,rx:-.62,rez:-.95,rex:-.95,headX:s?.25:.32,headZ:.26},i),R.headY=0,R.face="asleep",R.freeHands=!0,E.lookTarget.set(0,0),E.lastPointer=E.t,Object.assign(R,{tilt:r*i,legTilt:s?0:(-Math.PI/2-r+rh)*i,floorY:Tr+(s?.1:.02),headFree:!1,liftK:i,facing:.42*i});let o=Math.floor((t+To*.25)/To),a=Math.floor((t-To*.25)/To);R.once("snore"+o,R.t>1)&&ye.snore(),R.once("z"+a,R.t>1)&&(ft.getWorldPosition(Ve),Rt("z",Ve.clone().add(new v(.5,.35,.15)),{v:new v(.14,.32,0),size:.2,life:2.4,grow:.5,wob:.3}))},cleanup:()=>{Nc(!1),Gn("bedtime",{asleep:!1,wokeAt:ps})}};Pi.wake={dur:3.4,pose:(n,e)=>{let t=kt()==="baby",i=dt((n-.18)/.32),s=dt((n-.62)/.22),r=t?0:Va*(1-i);if(n<.18)R.face="surprised",We(e,{lz:-.5,lx:-.3,lez:.4,lex:-.4,rz:.5,rx:-.3,rez:-.4,rex:-.4},1);else if(n<.62){R.face="yawn";let l=Mt((n-.18)/.44,.3,.3);We(e,{lz:-2.5,lx:0,lez:-.3,lex:0,rz:2.5,rx:0,rez:.3,rex:0,headX:-.15},l)}else R.face=n<.85?"sleepy":null;R.headY=0,R.freeHands=!0,Object.assign(R,{tilt:r,legTilt:t?0:(-Math.PI/2-r+rh)*(1-s),floorY:(Tr+(t?.1:.02))*(1-s),headFree:!1,liftK:1-s,facing:.42*(1-s)});let o=dt(n/.12),a=dt((n-.6)/.15);gn.rotation.x=-.9*o,gn.position.y=(t?-.05:0)+.28*o,gn.position.z=(t?If:0)-.12*o,gn.scale.setScalar(Math.max(.001,(t?.86:1)*(1-a))),si.userData.pop=1-s,si.visible=s<.98,Xi.visible=!t&&s<.4,R.once("start",!0)&&(E.bounceV+=1.2,ye.bleep(),Gn("bedtime",{asleep:!1,wokeAt:ps})),R.once("yawn",n>.2)&&ye.yawn(),R.once("hop",n>.66)&&(E.bounceV+=1,ye.thudStep())},cleanup:()=>Nc(!1)};function Lf(n){if(!yn("sleep",!0))return!1;if(n){R.t=2;let e=kt()==="baby";E.tilt=e?0:Va,E.legTilt=e?0:-Math.PI/2-Va+rh,E.facing=.42}else si.userData.pop=0;return Gn("bedtime",{asleep:!0}),yf("stash_pet_asleep",{instant:!!n}),!0}function Df(){return Ha()?(iM(),yf("stash_pet_woken",{}),Zi?(ms(!0),Gn("bedtime",{asleep:!1,wokeAt:ps}),!0):(R.name="wake",R.t=0,R.dur=Pi.wake.dur,R.fired={},!0)):!1}var sM=new v(1.25,0,.3),Bn=(()=>{let n=se(Ar);n.position.copy(sM);let e=O(new ke(.17,.13,.38,32,1,!0),ee("#64748b",{roughness:.45,metalness:.3,side:vt}),n,"item");e.position.y=.19,O(new ke(.13,.13,.01,32),ee("#334155"),n,"item").position.y=.005;let t=O(new An(.17,.016,10,40),ee("#22c55e",{roughness:.4}),n,"item");return t.rotation.x=Math.PI/2,t.position.y=.38,hs(n,.07,{bg:"#22c55e",size:.8}).position.set(0,.2,.155),n.userData.pop=1,n.visible=!1,n})();Bn.name="bin";var $t=null,jn={on:!1,from:new v,to:new v,t:0};function T0(n){if(n){$t||($t=vr.coffee()),La($t,pt.holdFix),$t.position.set(0,0,0),$t.rotation.set(0,0,0),$t.visible=!0;let e=Cn.coffee;vn(pt,e.type,e.r,e)}else $t&&($t.visible=!1,La($t,pt.holdFix),vn(pt,"open"));jn.on=!1}Pi.morning={dur:7.6,pose:(n,e,t)=>{let i=kt()==="baby",s=(h,u)=>dt((n-h)/(u-h)),r=s(.06,.24),o=s(.26,.36),a=i?0:Va*(1-r);Object.assign(R,{tilt:a,legTilt:i?0:(-Math.PI/2-a+rh)*(1-o),floorY:(Tr+(i?.1:.02))*(1-o),headFree:!1,liftK:1-o,facing:.42*(1-o),freeHands:!0}),R.headY=0;let l=s(0,.08),c=s(.28,.36);if(gn.rotation.x=-.9*l,gn.position.y=(i?-.05:0)+.28*l,gn.position.z=(i?If:0)-.12*l,gn.scale.setScalar(Math.max(.001,(i?.86:1)*(1-c))),si.userData.pop=1-o,si.visible=o<.98,Xi.visible=!i&&o<.4,R.once("start",!0)&&(Gn("bedtime",{asleep:!1,wokeAt:ps}),yf("stash_pet_morning",{})),n<.06?R.face="sleepy":n<.3&&(R.face="yawn",We(e,{lz:-2.5,lx:0,lez:-.3,lex:0,rz:2.5,rx:0,rez:.3,rex:0,headX:-.15},Mt((n-.06)/.24,.3,.3))),R.once("yawn",n>.08)&&ye.yawn(),i){n>=.3&&(R.face=n<.8?"sleepy":"cheer"),R.once("hop",n>.8)&&(E.bounceV+=1.4,ye.up(),xn("star",10));return}if(R.once("cup",n>.36)&&(T0(!0),Bn.visible=!0,Bn.userData.pop=0,ye.pick()),$t&&$t.visible&&!jn.on&&$t.scale.setScalar(Math.max(.001,s(.36,.4))),R.rightUpright=n>.36&&n<.72?1:0,n>=.3&&n<.4)R.face="sleepy";else if(n>=.4&&n<.66){let h=Mt((n-.4)/.26,.2,.2);We(e,{rz:.14,rx:-1.55,rez:-.44,rex:-.5,headX:.18,headZ:-.08,lean:.03},h),R.headY=.42*h,R.face=h>.6?"sip":"sleepy",h>.6&&R.beat(.45)&&ye.slurp()}else n>=.66&&n<.72?(R.face="squint",We(e,{rz:.35,rx:-1.3,rez:-1.2,rex:-.6},s(.66,.7))):n>=.72&&n<.84?(We(e,{rz:1.25,rx:-.5,rez:-.2,rex:-.1},s(.72,.75)),R.face="surprised",E.lookTarget.set(.9,-.2),E.lastPointer=E.t):n>=.84&&(R.face=n<.9?"big":"cheer",We(e,{lz:-2,lex:0,rz:2,rex:0},Mt((n-.84)/.16,.25,.3)));R.once("throw",n>.73)&&$t&&(Tt.attach($t),jn.on=!0,jn.t=0,jn.from.copy($t.position),Bn.updateWorldMatrix(!0,!1),Bn.localToWorld(jn.to.set(0,.42,0)),vn(pt,"open"),ye.whoosh()),R.once("awake",n>.85)&&(E.bounceV+=1.6,E.surprise=0,ye.up(),xn("star",14),E.flash=1),n>.9&&(Bn.userData.pop=Math.max(0,1-(n-.9)/.08))},cleanup:()=>{Nc(!1),T0(!1),Bn.visible=!1}};function wm(){return Ha()?Zi?(ms(!0),!0):(R.name="morning",R.t=0,R.dur=Pi.morning.dur,R.fired={},R.lastBeat=-1,!0):!1}function rM(n){if(Bn.visible){let t=Bn.userData.pop;R.name==="morning"&&t<1&&R.t/R.dur<.9&&(Bn.userData.pop=Math.min(1,t+n*2.6));let i=Bn.userData.pop>=1?1:1+2.2*Math.pow(Bn.userData.pop-1,3)+1.2*Math.pow(Bn.userData.pop-1,2);Bn.scale.set(1,Math.max(.001,i),1)}if(!jn.on||!$t)return;jn.t=Math.min(1,jn.t+n/.7);let e=jn.t;$t.position.lerpVectors(jn.from,jn.to,e),$t.position.y+=Math.sin(e*Math.PI)*.7*E.scale,$t.rotation.x+=n*9,$t.rotation.z-=n*5,e>=1&&(jn.on=!1,$t.visible=!1,ye.thud(),setTimeout(()=>ye.ding(),90))}var xc=new v,zc=0;function oM(n,e){if(si.visible){let t=si.userData,i=Math.max(1,mt.scale.x);_t.updateMatrixWorld(!0),Hs[0].children[1].getWorldPosition(xc),_t.worldToLocal(xc);let s=Tr+.04,r=Math.max(.12,xc.y+.16-s),o=xc.z+.1;t.legs.scale.set(.4*i+.12,r,Math.max(.7,o+.75)),t.legs.position.set(0,s,o-.12),t.legs.visible=kt()!=="baby",R.name==="sleep"&&t.pop<1&&(t.pop=Math.min(1,t.pop+n*2.4));let a=t.pop>=1?1:1+2.2*Math.pow(t.pop-1,3)+1.2*Math.pow(t.pop-1,2);si.scale.set(1,Math.max(.001,a),1)}if(Xi.visible){let t=mt.scale.x,i=mt.scale.z,s=mt.scale.y,r=It[0]*2*t*1.16+.04,o=It[2]*2*i*1.18+.04;Xi.userData.wrap.scale.set(r/2,.24*s,o/2),Xi.userData.wrap.position.set(0,(jt-.12)*s,.02),Xi.userData.fold.scale.set(r/2*.86,.06,o/2*.86),Xi.userData.fold.position.set(0,(jt+.07)*s,.02)}if(rM(n),!(e<zc)){if(zc=e+5,Ha()&&!E0()){wm();return}E0()&&!Em()&&G.life==="ok"&&!R.name&&!On&&!E.kit&&Lf(e<1)}}var aM=n=>(n+To*.25)/To%1;function lM(n,e,t){let i=e/Jc,s=(t.lx||0)*24*i,r=(t.ly||0)*16*i,o=164*i+r;n.save(),n.shadowBlur=0,[164*i+s,348*i+s].forEach(a=>{let l=a<e/2?-1:1;n.fillStyle="#0b1220",n.beginPath(),n.moveTo(a-72*i,o-84*i),n.lineTo(a+72*i,o-84*i),n.lineTo(a+72*i,o+(l>0?14:2)*i),n.quadraticCurveTo(a,o+16*i,a-72*i,o+(l<0?14:2)*i),n.closePath(),n.fill(),n.strokeStyle=t.col,n.globalAlpha=.95,n.lineWidth=10*i,n.lineCap="round",n.beginPath(),n.moveTo(a-48*i,o+(l<0?12:4)*i),n.quadraticCurveTo(a,o+14*i,a+48*i,o+(l>0?12:4)*i),n.stroke(),n.globalAlpha=.5,n.lineWidth=7*i,n.beginPath(),n.moveTo(a-38*i,o+52*i),n.quadraticCurveTo(a,o+68*i,a+38*i,o+52*i),n.stroke()}),n.restore()}var Er=(()=>{let n=im(512,256,16,{seed:5,fade:.12,speed:1.2,repeat:[3,1]}),e=tt(4,128,(i,s,r)=>{let o=i.createLinearGradient(0,0,0,r);o.addColorStop(0,"#000"),o.addColorStop(.12,"#fff"),o.addColorStop(.7,"#aaa"),o.addColorStop(1,"#000"),i.fillStyle=o,i.fillRect(0,0,s,r)}),t=new it(new ke(.98,1.08,1.7,64,1,!0,.7,Math.PI*2-1.4),new tn({map:n.tex,alphaMap:e,color:"#4ade80",transparent:!0,opacity:.75,blending:Oi,depthWrite:!1,side:vt}));return t.position.y=.85,t.userData.noHit=!0,t.userData.glow=!0,t.castShadow=!1,t.visible=!1,_t.add(t),t.userData.step=n.step,t})();var cM=new bt,hM=new bt,uM=new bt;function fM(n,e){var D;let t=G.life,i=t!=="dead",s=kt(),r=s==="baby",o=G.body;Yb(n)||(yt.round=Pt(yt.round,i?o.round:o.round*.6,1.4,n)),yt.jitter=Pt(yt.jitter,i&&t==="ok"?o.jitter:0,2,n),yt.party=Pt(yt.party,i&&t==="ok"?o.party:0,2,n),yt.buff=Pt(yt.buff,o.buff,1.4,n);let a=yt.round,l=E.puff||0,c=1+Lt(-E.bounceV*.012,-.03,.05)*a,h=(1+.72*a+.06*l)*c,u=1+.86*a+.1*l;r||mt.scale.set(h,mt.scale.y*(1+.1*a),u);let f=rt.visible?rt.scale.x:1,d=.074*(((D=G._armK)==null?void 0:D.k)||1)*(1+.6*yt.buff)*(1+.28*a),g=Math.max((.45+.31*a+.025*l)*f+.05*yt.buff,It[0]*h*f+d*.7+.018);Ut.g.position.x=-g,pt.g.position.x=g;let y=It[2]*u*(rt.visible?rt.scale.z:1),p=R.name==="bench"?Math.max(0,y-.17)*Mt(R.t/R.dur,.12,.12):0;[Ut,pt].forEach(L=>{L.g.position.z=p}),E.legSpread=R.name==="jacks"?R.legSpread:Pt(E.legSpread||0,R.legSpread||0,14,n),Hs.forEach((L,V)=>{let T=V?1:-1;L.position.x=T*(.14+.13*a+.15*E.legSpread),L.rotation.z=T*.32*E.legSpread,L.scale.set(1+.5*a,1-.14*a,1+.4*a),L.rotation.y=T*.32*a}),Rf.visible=!r&&a>.2&&!rt.visible,_m.scale.setScalar(Lt((a-.2)*2,.001,1));let m=new v(mt.scale.x*_r.scale.x,mt.scale.y*_r.scale.y,mt.scale.z*_r.scale.z),x=1+.12*a,_=1+.3*a,M=_/mt.scale.x,U=_/mt.scale.z,I=!r&&Gs[G.wear.top],A=G.wear.neck&&Et.get(G.wear.neck);if(A&&A.visible){let L=T=>T.isMesh&&(T.geometry.type==="TorusGeometry"||T.geometry.type==="TubeGeometry");A.children.forEach(T=>{L(T)&&T.scale.set(M/_r.scale.x,1,U/_r.scale.z)}),(A.position.z>.15?[A]:A.children.filter(T=>!L(T))).forEach(T=>{T.userData.base||(T.updateMatrix(),T.userData.base={p:T.position.clone(),q:T.quaternion.clone(),s:T.scale.clone()},T.matrixAutoUpdate=!1);let N=T.userData.base,H=N.p.z;if(N.p.z>.15&&A!==T){let q=ei(It,zt,N.p.x*_r.scale.x,N.p.y-jt);H=q+(N.p.z-q)/m.z}else if(A===T){let q=ei(It,zt,N.p.x,N.p.y-jt);H=q+(N.p.z-q)/m.z}T.userData.onRing&&(H=N.p.z*U),T.matrix.makeTranslation(N.p.x*(T.userData.onRing?M:1),N.p.y,H).multiply(cM.makeScale(1/m.x,1/m.y,1/m.z)).multiply(uM.makeRotationFromQuaternion(N.q)).multiply(hM.makeScale(N.s.x*x,N.s.y*x,N.s.z*x)),T.matrixWorldNeedsUpdate=!0})}["hoodie_hood",I&&I.extra].forEach(L=>{let V=L&&Et.get(L);V&&V.visible&&V.scale.set(M,1,U)});let F=!r&&rt.visible&&Gs[G.wear.top]?G.wear.top:null;if(F){let L=Math.round(mt.scale.x/mt.scale.y*5)/5;L!==rt.userData.aspect&&(rt.userData.aspect=L,rt.material=rm("t:"+F,Gs[F],L))}let S=(1+.6*yt.buff)*(1+.28*a);[Ut,pt].forEach(L=>{let V=G._armK||{k:1,k2:1};L.upper.scale.set(V.k*S,1,V.k*S);let T=(1+.32*yt.buff)*(1+.22*a);L.fore.scale.set(V.k2*T,1,V.k2*T)});{let L=G._armK||{k:1,k2:1},V=L.k2*(1+.32*yt.buff)*(1+.22*a);ds.forEach(q=>q.scale.set(1,1+.9*(V-1),1));let T=G.wear.watch&&Et.get(G.wear.watch);T&&T.scale.set(V,1,V);let N=G._held&&Cn[G._held],H=Math.round(Math.max(0,Ut.fore.scale.x-1)*.07*400)/400;N&&!E.kit&&H!==Ut.fat&&(Ut.fat=H,vn(Ut,N.type,N.r,{...N,dz:(N.dz||0)+(N.type==="wrap"||N.type==="flat"||N.type==="cradle"?H:0),dy:(N.dy||0)+(N.type==="pinch"||N.type==="cradle"?H:0)}))}let b=yt.jitter;if(b>.01&&(_t.position.x+=Math.sin(e*57)*.008*b,pi.rotation.z+=Math.sin(e*43)*.022*b,i&&e>(E.nextZap||0)&&(E.nextZap=e+fe(1.2,2.6)/Math.max(.3,b),Rt("spark",Ve.clone().add(new v(fe(-.5,.5),.75*E.scale,fe(0,.3))),{v:new v(fe(-.4,.4),.5,0),size:.09,life:.4,add:!0}))),Kb.forEach((L,V)=>{let T=i&&V<o.bags&&!E.kit,N=Pt(L.scale.x,T?1:.001,6,n);L.scale.setScalar(N),L.visible=N>.01}),ft.getWorldPosition(Ve),vm.forEach((L,V)=>{let T=i&&V<o.pings;if(L.k=Pt(L.k,T?1:0,5,n),L.s.visible=L.k>.02,!L.s.visible)return;let N=Math.max(1,o.pings),H=e*.55+V/N*Math.PI*2;T&&Math.random()<n*.12&&(L.pop=1,V===0&&ye.ding()),L.pop=Math.max(0,L.pop-n*3),L.s.position.set(Ve.x+Math.cos(H)*.98*E.scale,Ve.y+(.38+Math.sin(e*2.2+L.ph)*.06)*E.scale,Ve.z+Math.sin(H)*.62*E.scale+.05),L.s.scale.setScalar((.22+L.pop*.09+Math.sin(e*9+L.ph)*.006)*L.k*E.scale)}),yt.party>.3&&i&&e>(E.nextConfetti||0)){E.nextConfetti=e+fe(4,7);for(let L=0;L<10;L++)Rt("glow",Ve.clone().add(new v(fe(-.6,.6),.9,fe(0,.4))),{v:new v(fe(-.3,.3),fe(-.2,.3),fe(-.1,.2)),g:.8,size:.05,life:1.6,add:!0,color:new ge().setHSL(Math.random(),.9,.6).getHex()})}if(G.mood==="angry"&&i&&t==="ok"&&e>(E.nextSteam2||0)){E.nextSteam2=e+.45;let L=Math.random()<.5?-1:1;Rt("glow",Ve.clone().add(new v(L*.62*E.scale,.3*E.scale,0)),{v:new v(L*.25,.5,0),size:.12,grow:1.4,life:.9,color:14870768,wob:.2})}E.puff=Math.max(0,l-n*.6),dM(n,y)}var A0=new v(0,-1,0);function dM(n,e){if(E.kit!=="bench")return;let t=!!R.benchPress,i=dt((R.t/R.dur-.14)/.04)*(1-dt((R.t/R.dur-.75)/.04));if(E.press=Pt(E.press||0,R.press||0,12,n),yi.visible=t&&i>.98,!t)return;let s=E.press,r=yi.userData.halfGrip;yi.position.set(0,.48+.12*s,e+.11+.09*s),yi.quaternion.identity(),[Ut,pt].forEach(o=>{let a=new rn().setFromAxisAngle(new v(0,1,0),o.s*Math.PI/2),l=o.holdIn.position.clone();l.x*=o.s,l.applyQuaternion(a);let c=new v(o.s*r,yi.position.y,yi.position.z).sub(l),h=c.clone().sub(o.g.position),u=h.length(),f=.19,d=.205,g=Lt(u,.016,f+d-.001),y=h.normalize(),p=(f*f-d*d+g*g)/(2*g),m=Math.sqrt(Math.max(0,f*f-p*p)),x=new v(o.s,0,0).addScaledVector(y,-o.s*y.x).normalize(),_=o.g.position.clone().addScaledVector(y,p).addScaledVector(x,m),M=new rn().setFromUnitVectors(A0,_.clone().sub(o.g.position).normalize()),U=new rn().setFromUnitVectors(A0,c.clone().sub(_).normalize());o.g.quaternion.slerp(M,i),o.elbow.quaternion.slerp(M.clone().invert().multiply(U),i),o.handUp.quaternion.slerp(U.clone().invert().multiply(a),i)})}function mf(n){return Math.min(Ao(n.children[1],-9,1),Ao(n.children[2],-9,1))}function pM(){if(R.name==="treadmill"&&Ai.visible){Ai.position.y=-_t.position.y/_t.scale.y;let n=Ai.position.y+Ai.userData.beltY*Ai.scale.y,e=R.runPace||0,t=[];Hs.forEach((i,s)=>{let r=((R.step/(Math.PI*2)+s*.5)%1+1)%1,o=r>=.5,a=o?(r-.5)*2:r*2,l=.15*e,c=o?qt(-l,l,dt(a)):qt(l,-l,a);i.position.z=c,i.rotation.x=-Math.atan2(c,Ri)*.55,t[s]=o?Math.sin(a*Math.PI)*.12*e:0}),_n.position.y+=n+.025*e,Hs.forEach((i,s)=>{let r=mf(i),o=n+.004+t[s],a=_t.worldToLocal(i.parent.localToWorld(new v)),l=_t.worldToLocal(i.parent.localToWorld(new v(0,1,0)));i.position.y+=(o-r)/(l.y-a.y)})}else if(R.name==="jacks"){_t.position.y=(R.jumpHeight||0)*_t.scale.y;let n=Math.min(...Hs.map(mf));_n.position.y+=.004-n}}var Tm={tilt:0,legTilt:0,floorY:null,headFree:!1,freeHands:!1,legSpread:0,liftK:1,effort:0,strain:0,legKick:0,benchPress:!1,press:0,runPace:0,jumpHeight:0},Oc={sip:"drink",flip:"coin",tug:"balloon",scroll:"phone",selfie:"phone",lick:"icecream",shake:"piggy",read:"receipt"};function yn(n,e){let t=Pi[n];if(!t||On||Oc[n]&&!(G._held&&Cn[G._held]&&Cn[G._held].kind===Oc[n])||R.name&&!e)return!1;if(R.name&&ms(!0),qs[n]){let i=G._held&&Et.get(G._held);i&&(i.visible=!1)}return Object.assign(R,{name:n,t:0,dur:t.dur,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,step:0,stepAmp:0,legX:0,fired:{},lastBeat:-1,lastT:void 0,...Tm}),!0}function ms(n){let e=R.name,t=Pi[R.name];t&&t.end&&!n&&t.end(),t&&t.cleanup&&t.cleanup(),Object.assign(R,{name:null,face:null,headY:null,item:null,rightUpright:0,bob:0,sway:0,walkX:0,facing:0,stepAmp:0,legX:0,...Tm}),vn(pt,"open"),qs[e]&&Gn("workoutComplete",{completed:!n,workout:e})}R.once=(n,e)=>!e||R.fired[n]?!1:(R.fired[n]=!0,!0);R.beat=n=>{let e=Math.floor(R.t/n);return e===R.lastBeat?!1:(R.lastBeat=e,!0)};function mM(n,e){R.name&&Pi[R.name].pose(Lt(R.t/R.dur,0,1),n,e)}function R0(){let n=new Date().getHours(),t=n>=22||n<6?["nod","nod","stretch","sit"]:["stretch","walk","dance","sit"],i=G._held&&Cn[G._held]?Cn[G._held].kind:null;i&&t.push(...Array(3).fill({drink:"sip",coin:"flip",balloon:"tug",phone:"scroll",icecream:"lick",piggy:"shake",receipt:"read"}[i]).filter(Boolean)),i==="phone"&&t.push("selfie","selfie"),G.wear.watch&&t.push("wrist","wrist");let s=G.body||{};return s.round>.3&&t.push("belly","belly","munch"),s.party>.3&&t.push("dance","dance"),s.jitter>.3&&t.push("buzz","buzz"),s.pings>0&&t.push("swat"),s.buff>.3&&t.push("flex","flex"),t}function yo(n,e="gym"){let t=G._held&&Et.get(G._held);if(Object.values(qs).flat().forEach(i=>{i.visible=!1}),n){t&&(t.visible=!1),["hat","back","bag"].forEach(s=>{let r=G.wear[s],o=r&&Et.get(eh(s,r));o&&(o.visible=!1)}),G._hover=!1,Uo.visible=kt()!=="kid",Er.visible=!1;let i=e==="pilates"||e==="jacks"?"open":"fist";vn(Ut,i),vn(pt,i),ds.forEach(s=>{s.visible=e==="gym"}),(qs[e]||[]).forEach(s=>{s.visible=!0,s.userData.pop=s.parent===Ar&&s!==yi?0:1}),e==="bench"&&(yi.userData.fit(Math.abs(pt.g.position.x)+.05),yi.visible=!1,E.press=0),M0(!0),E.kit=e}else ds.forEach(i=>{i.visible=!1}),M0(!1),E.kit=null,Xs()}var _o=()=>{E.kit?yo(!1):Xs(),E.heldBack=E.t+.6};function as(n=2,e=1){if(G.life!=="ok")return;let t=new v;ft.getWorldPosition(t);for(let i=0;i<n;i++){let s=Math.random()<.5?-1:1,r=Math.random()<.3;Ve.set(r?fe(-.4,.4):s*.64,r?.5:fe(.05,.38),fe(.05,.4)),ft.localToWorld(Ve);let o=Ve.clone().sub(t).setY(0).normalize();Rt("drop",Ve.clone(),{v:o.multiplyScalar(fe(.5,.9)*e).add(new v(0,fe(.6,1.1)*e,fe(0,.3))),g:4.2,size:fe(.055,.075)*E.scale,life:1.6,aspect:.66,align:!0,splash:!0})}}function gM(){let n=Math.random()<.5?-1:1;Ve.set(n*.66,fe(-.15,.3),fe(-.1,.35)),ft.localToWorld(Ve),Rt("drop",Ve.clone(),{v:new v(n*.08,-.15,.04),g:3.2,size:fe(.045,.06)*E.scale,life:1.5,aspect:.66,align:!0,splash:!0})}var Uf=new dr(16777215,0,2.6,2);Tt.add(Uf);function yM(){let n=Et.get("phone");if(!n)return;n.getWorldPosition(Ve),Uf.position.copy(Ve),E.camFlash=1,ye.shutter(),Rt("glow",Ve.clone(),{size:.9,life:.28,add:!0,color:16777215});for(let t=0;t<6;t++)Rt("spark",Ve.clone(),{v:new v(fe(-.6,.6),fe(-.3,.6),fe(0,.5)),size:.06,life:.45,add:!0,drag:3});let e=document.createElement("canvas");e.width=192,e.height=130,qa(e.getContext("2d"),192,130,{expr:"wink",col:Io(),glow:.9,t:E.t}),Fo._photo=tt(220,260,(t,i,s)=>{t.fillStyle="#f8fafc",mn(t,0,0,i,s,10),t.fill();let r=t.createLinearGradient(0,14,0,196);r.addColorStop(0,"#38bdf8"),r.addColorStop(1,"#a78bfa"),t.fillStyle=r,t.fillRect(14,14,i-28,182),t.fillStyle="#e2e8f0",mn(t,40,44,i-80,120,40),t.fill(),t.drawImage(e,50,62,i-100,82),t.fillStyle="#0f172a",t.font="700 22px -apple-system, Arial",t.textAlign="center",t.fillText("me + my stash",i/2,232)})}function _M(){let n=Et.get("phone");!n||!Fo._photo||(n.getWorldPosition(Ve),Rt("_photo",Ve.clone().add(new v(0,.1,.1)),{v:new v(.12,.42,.2),size:.34,aspect:220/260,life:2.2,drag:1.2,wob:.12}))}function vM(){let n=G._held&&Et.get(G._held);n&&(n.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new v(fe(-.03,.03),.16,.02)),{v:new v(0,.25,0),size:.03,life:.6,add:!0,color:16777215}),ye.slurp())}var Fc=new ic,kc=new j,vo=null,kn=null;Vn.addEventListener("pointerdown",n=>{vo={x:n.clientX,y:n.clientY,t:performance.now()},dm(),pm(n);let e=xM(n);kn=e&&e.part==="head"&&G.life==="ok"?{x:n.clientX,y:n.clientY,dist:0}:null,kn&&(Yt.enabled=!1)});Vn.addEventListener("pointermove",n=>{pm(n),kn&&(kn.dist+=Math.hypot(n.clientX-kn.x,n.clientY-kn.y),kn.x=n.clientX,kn.y=n.clientY,kn.dist>60&&(kn.dist=0,R.name!=="pet"?(yn("pet",!0),ye.purr(),Gn("tap",{part:"pat"})):R.t=Math.min(R.t,.4)))});var Am=n=>{vo&&!(kn!=null&&kn.dist)&&Math.hypot(n.clientX-vo.x,n.clientY-vo.y)<10&&performance.now()-vo.t<450&&bM(n),vo=null,kn=null,Yt.enabled=!0};Vn.addEventListener("pointerup",Am);Vn.addEventListener("pointercancel",Am);function xM(n){let e=Vn.getBoundingClientRect();kc.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Fc.setFromCamera(kc,cn);let t=Fc.intersectObject(_t,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&ri(r.object));if(!t.length)return null;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;return{part:s||"body",point:t[0].point,object:t[0].object}}function ri(n){for(;n;){if(!n.visible)return!1;n=n.parent}return!0}function bM(n){let e=Vn.getBoundingClientRect();kc.set((n.clientX-e.left)/e.width*2-1,-((n.clientY-e.top)/e.height)*2+1),Fc.setFromCamera(kc,cn);let t=Fc.intersectObject(_t,!0).filter(r=>!r.object.userData.noHit&&!r.object.isSprite&&!r.object.isLine&&ri(r.object));if(!t.length)return;let i=t[0].object,s=null;for(;i&&!s;)s=i.userData.part,i=i.parent;MM(s||"body",t[0].point)}function MM(n,e){let t=G.life;Gn("tap",{part:n});let i=E.t;if(E.taps=E.taps.filter(r=>i-r<2.2),E.taps.push(i),t==="dead"){E.plantWiggle=1,$e(220,.4,{vol:.05,slide:.8});return}if(No()){Df();return}if(E.taps.length>=5&&t!=="critical"){E.taps=[],E.spin=1,E.dizzy=1.8,ye.whoosh(),setTimeout(()=>ye.giggle(),500);return}if(t==="critical"){Rm(10),ye.zap(),E.bounceV+=.6;return}if(t==="glitch"){E.glitchJit=fe(-.2,.2),ye.zap();return}if(t==="low"){E.squint=.6,ye.snore();return}if(n==="antenna"){E.flash=1,ye.bleep(),xn("star",6);return}if(n==="slot"||n==="body"&&e.y<.9){let r=new v;Sf.getWorldPosition(r),th(r,1,.6),Rt("plus",r.clone().add(new v(0,.15,.2)),{v:new v(0,.7,0),size:.24,aspect:2,life:1.1}),ye.coin(),E.bounceV+=.9;return}if(n==="arm"){if(G.wear.watch&&e.x>0&&yn("wrist",!0))return;E.wave=1.2,ye.giggle();return}if(n==="item"){let r=G._held&&Cn[G._held]?Cn[G._held].kind:null,o={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[r];if(r==="phone"&&(o=(E.phoneTaps=(E.phoneTaps||0)+1)%2?"selfie":"scroll"),o&&EM(e)&&yn(o,!0))return;E.bounceV+=.8,ye.pick(),xn("star",5);return}if(n==="plant"){E.bounceV+=.8,ye.pick(),xn("star",5);return}E.squint=1.1,E.bounceV+=1.5,ye.boop();let s=new v;ft.getWorldPosition(s);for(let r=0;r<5;r++)Rt("heart",s.clone().add(new v(fe(-.5,.5),fe(.1,.5),.5)),{v:new v(fe(-.3,.3),fe(.7,1.2),.1),size:fe(.1,.17),life:fe(1,1.5),wob:.4})}function EM(n){let e=G._held&&Et.get(G._held);return e?(e.getWorldPosition(Ve),Ve.distanceTo(n)<.45):!1}function Rm(n){let e=new v;Qc[1].getWorldPosition(e);for(let t=0;t<n;t++)Rt("spark",e.clone().add(new v(.06,.05,.05)),{v:new v(fe(.2,1.4),fe(.4,1.6),fe(-.4,.6)),g:4,size:fe(.04,.09),life:fe(.35,.7),add:!0})}var Ve=new v,C0=new rn,SM=new rn,Bc=performance.now(),P0=!0,Hc=0;function Nf(n){let e=Math.min(.05,(n-Bc)/1e3);Bc=n,E.t+=e,Cm(e),IM(e),Yt.update(),Lc(),!gr.checked&&E.t>1&&(gr.frames++,gr.time+=e,gr.time>2.5&&(gr.checked=!0,gr.time/gr.frames>.024&&(ni=null,Qn=null,Rn.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),zf()))),P0&&(P0=!1,Gn("ready",{ms:Math.round(performance.now())})),Hc=E.paused?0:requestAnimationFrame(Nf)}function Cm(n){let e=E.t,t=G.life,i=kt(t);if(["squint","dizzy","spin","boot","charge","wave","flash","plantWiggle","surprise","idleFaceT"].forEach(T=>{E[T]>0&&(E[T]=Math.max(0,E[T]-n*(T==="spin"?1.25:T==="flash"?2.5:1)))}),E.crtOn&&(E.crt=Math.min(1,E.crt+n/.9),E.crt>=1&&(E.crtOn=!1,E.crt=0)),E.nextBlink-=n,E.nextBlink<=0&&(E.blinkT=.16,E.nextBlink=fe(2,5.2),Math.random()<.2&&(E.nextBlink=.25)),E.blinkT>0?(E.blinkT-=n,E.blink=Math.sin(Lt(1-E.blinkT/.16,0,1)*Math.PI)):E.blink=0,E.nextIdle-=n,E.nextIdle<=0&&!No()){if(E.nextIdle=fe(8,15),t==="ok"&&G.mood==="angry"&&!Zi&&i!=="baby"&&!R.name)yn(Math.random()<.6?"stomp":bc(R0()));else if(t==="ok"&&G.mood==="happy"&&!Zi){let T=Math.random();i!=="baby"&&!R.name&&T<.55?yn(bc(R0())):T<.66?E.squint=.9:T<.8?(E.idleFace=bc(["calm","smirk","tongue","kawaii"].filter(N=>N!==G.face)),E.idleFaceT=1.4):T<.9&&i!=="baby"?E.wave=1.1:(E.surprise=.7,E.bounceV+=.7)}}e-E.lastPointer>3&&(E.nextWander-=n,E.nextWander<=0&&(E.lookTarget.set(fe(-.7,.7),fe(-.4,.5)),E.nextWander=fe(1.6,3.6)));let s=t!=="dead";E.look.x=Pt(E.look.x,s?E.lookTarget.x:0,6,n),E.look.y=Pt(E.look.y,s?E.lookTarget.y:0,6,n);let r=W0[i];E.scaleV+=(r-E.scale)*120*n,E.scaleV*=Math.exp(-9*n),E.scale+=E.scaleV*n,E.bounceV+=-E.bounceY*160*n,E.bounceV*=Math.exp(-7*n),E.bounceY+=E.bounceV*n;let o=G.mood==="cheer"&&t!=="dead"&&!i0()?Math.abs(Math.sin(e*4.5))*.12:0,a=G._hover&&t!=="dead"?.16+Math.sin(e*2.2)*.05:0;E.hoverY=Pt(E.hoverY,a,3,n);let l=yt.round,c=Math.sin(e*(t==="low"?1.2:2.1-.7*l))*(Zi?.004:.012+.018*l),h=R.name&&qs[R.name]?1:1-Lt(E.bounceV*.02,-.06,.06);_t.scale.set(E.scale/Math.sqrt(h),E.scale*h,E.scale/Math.sqrt(h)),_t.position.y=Math.max(0,E.bounceY)+o+E.hoverY,_t.rotation.y=(E.spin>0?(1-E.spin)*Math.PI*2:0)+(E.facing||0),mt.scale.y=1+c,pi.position.y=(i==="baby"?.1:.74-.07*l)+c*.6,R.name&&(R.t+=n,(R.t>=R.dur||t!=="ok")&&ms(t!=="ok")),oM(n,e);let u=R.name&&R.effort||0;E.sweat=Lt((E.sweat||0)+(u?u*.2:t==="ok"?-.045:-.3)*n,0,1),t==="ok"&&i!=="baby"&&E.sweat>.12&&Math.random()<n*E.sweat*2.4&&gM(),t==="ok"&&i!=="baby"&&E.sweat>.5&&u>.7&&e>(E.nextHeat||0)&&(E.nextHeat=e+fe(.5,1.1),ft.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new v(fe(-.4,.4),.6*E.scale,fe(-.1,.2))),{v:new v(fe(-.05,.05),.45,0),size:.1,grow:1.6,life:1.1,wob:.25,color:14870768}));let f=mm(e),d=t==="dead"?4:12.5,g=.9;y0.forEach(T=>{let N=(_c[T]||0)+(d*d*(f[T]-Ti[T])-2*g*d*(_c[T]||0))*n;_c[T]=N,Ti[T]+=N*n}),R.name==="jacks"&&y0.forEach(T=>{Ti[T]=f[T],_c[T]=0});let y=R.strain?Math.sin(e*43)*.03*R.strain:0;Ut.g.rotation.set(Ti.lx+y,0,Ti.lz),Ut.elbow.rotation.set(Ti.lex-y,0,Ti.lez),pt.g.rotation.set(Ti.rx-y,0,Ti.rz),pt.elbow.rotation.set(Ti.rex+y,0,Ti.rez),[Ut,pt].forEach(T=>{let N=T===Ut?G._held&&i!=="baby"&&!R.freeHands?1:0:R.rightUpright||0;T.upright=Pt(T.upright,N,10,n)}),Cc();let p=t==="ok"&&!R.name?Math.sin(e*.7)*.018:0;E.lean=Pt(E.lean,f.lean+p,t==="dead"?1.6:5,n),_n.rotation.z=E.lean;let m=t==="dead"?1.6:7;pi.rotation.z=Pt(pi.rotation.z,f.headZ,m,n)+(R.strain?Math.sin(e*37)*.012*R.strain:0),pi.rotation.x=Pt(pi.rotation.x,f.headX+(s?-E.look.y*.12:0),m,n),ft.rotation.y=Pt(ft.rotation.y,R.headY!==null&&R.headY!==void 0?R.headY:s?E.look.x*.28:0,6,n),E.walkX=Pt(E.walkX||0,R.walkX||0,4,n),E.facing=Pt(E.facing||0,R.facing||0,5,n),_t.position.x=E.walkX,_t.position.y+=E.bob=Pt(E.bob||0,R.bob||0,6,n),E.legX=Pt(E.legX||0,R.legX||0,6,n),Hs.forEach((T,N)=>{T.position.y=-Ri,T.position.z=0,T.rotation.x=Math.sin((R.step||0)+N*Math.PI)*(R.stepAmp||0)+E.legX+(R.legKick||0)*(N?-1:1)}),_n.rotation.y=R.sway||0,E.tilt=Pt(E.tilt||0,R.tilt||0,4.5,n),E.legTilt=Pt(E.legTilt||0,R.legTilt||0,4.5,n),_n.rotation.x=E.tilt,Ef.rotation.x=E.legTilt;let x=R.floorY!==void 0&&R.floorY!==null?Qb(E.tilt,R.floorY,R.headFree)*(R.liftK??1):0;if(E.lift=Pt(E.lift||0,x,7,n),_n.position.set(0,Ri-Ri*Math.cos(E.tilt)+E.lift,-Ri*Math.sin(E.tilt)),R.floorY!==void 0&&R.floorY!==null){let T=Math.min(Ao(Ci),rt.visible?Ao(rt,(Do-jt)/rt.scale.y):9),N=Ao(jc),H=R.liftK??1,q=R.headFree?Math.max(R.floorY*H+.004-T,.012-N):R.floorY*H+.004-Math.min(T,N);q>0&&(_n.position.y+=q,E.lift+=q)}fM(n,e),Ba.visible&&Ba.position.set(0,.5*mt.scale.y,-(It[2]*mt.scale.z*(rt.visible?rt.scale.z:1)+.006));for(let T of[ih,sh,Ai]){if(!T.visible||(T.userData.pop??1)>=1)continue;T.userData.pop=Math.min(1,T.userData.pop+n*2.6);let N=T.userData.pop,H=1+2.2*Math.pow(N-1,3)+1.2*Math.pow(N-1,2),q=T.userData.base||Ve.set(1,1,1);T.scale.set(q.x,q.y*Math.max(.001,H),q.z)}pM(),rt.visible&&(mt.updateWorldMatrix(!0,!1),Ia.normal.set(0,1,0),Ia.constant=-Do,Ia.applyMatrix4(mt.matrixWorld));let _=G._held&&Et.get(G._held);if(_&&E.heldBack&&(E.t<E.heldBack?_.visible=!1:(_.visible=!E.kit,E.heldBack=0)),_){let T=R.item||{};_.position.set(T.x||0,(_.userData.baseY||0)+(T.y||0),T.z||0),_.rotation.set(T.rx||0,T.ry||0,T.rz||0)}{let T=pi.rotation.z+_n.rotation.z,N=pi.rotation.x,H=_t.position.y,q=E.antPrev?{z:T-E.antPrev.z,x:N-E.antPrev.x,y:H-E.antPrev.y}:{z:0,x:0,y:0};E.antPrev={z:T,x:N,y:H},E.antV=E.antV||{z:0,x:0},E.ant=E.ant||{z:0,x:0};let Q=t==="dead"?-.9:Math.sin(e*3)*.03,$=0;E.antV.z+=-q.z*40+(Q-E.ant.z)*120*n,E.antV.x+=-q.x*40-q.y*12+($-E.ant.x)*120*n,E.antV.z*=Math.exp(-6*n),E.antV.x*=Math.exp(-6*n),E.ant.z=Lt(E.ant.z+E.antV.z*n,-1,1),E.ant.x=Lt(E.ant.x+E.antV.x*n,-.6,.6),Uo.rotation.z=E.ant.z,Uo.rotation.x=E.ant.x}wf.position.x=Tf.position.x=t==="glitch"&&Math.random()<.15?fe(-.01,.01):0;let M=t==="dead",U=M?wM.set(xa.shell):gi.shell;De.shell.color.lerp(U,1-Math.exp(-4*n)),De.shade.color.lerp(M?TM.set(xa.shade):gi.shade,1-Math.exp(-4*n)),De.sleeve.color.lerp(M&&!rt.visible?AM.set(xa.shell):gi.sleeve,1-Math.exp(-6*n)),De.fore.color.lerp(M&&!(rt.visible&&gi.longSleeve)?CM.set(xa.shell):gi.fore,1-Math.exp(-6*n)),De.leg.color.lerp(M?RM.set(xa.shade):gi.leg,1-Math.exp(-6*n));let I=rf();go.set(I),E.camFlash>0&&(E.camFlash=Math.max(0,E.camFlash-n*4.5)),Uf.intensity=(E.camFlash||0)*9,Rn.toneMappingExposure=.86+(E.camFlash||0)*.55;let A=i==="grown"?2.6:1.6;t==="low"&&(A=.8),M&&(A=0),E.flash>0&&(A+=E.flash*6),t==="critical"&&(Math.random()<.08?E.flicker=fe(.15,1):E.flicker=Pt(E.flicker,1,4,n),A*=E.flicker),De.led.emissive.copy(go),De.led.emissiveIntensity=A,uf.emissive.copy(go),uf.emissiveIntensity=M?0:A*.55,Vs.material.color.copy(go),Vs.material.opacity=(t==="low"?.4:.9)+E.flash*.6,Vs.scale.setScalar(.5+Math.sin(e*3)*.04+E.flash*.5),Sr.material.color.copy(go),Sr.material.opacity=M?0:.7,Sr.visible=!M,za.color.copy(go),za.intensity=M?0:(t==="low"?.35:.9)*(t==="critical"?E.flicker:1),Kc.emissiveIntensity=M?.6:t==="low"?.85:1.3;let F=gm(e);F.expr==="asleep"&&(F.snore=Math.round(Math.exp(-aM(e)*5)*10)/10),F.tired=t==="ok"&&nM()&&!No()&&["dots","big","cat","robot","smirk","tongue","shy","sparkle","pixel","wink","heart","star","money"].includes(F.expr),F.chub=Math.round(yt.round*10)/10,F.sweat=t==="ok"&&i!=="baby"?Math.round(E.sweat*10)/10:0;let S=[F.chub,F.expr,F.col,(F.glow||0).toFixed(2),Math.round((F.lx||0)*30),Math.round((F.ly||0)*30),Math.round((F.blink||0)*12),F.crt?F.crt.toFixed(3):0,F.progress?F.progress.toFixed(2):0,F.expr==="glitch"||F.expr==="dizzy"||F.expr==="buzzed"||F.expr==="pant"||F.expr==="strain"||F.expr==="matrix"||F.sweat>.05?F.t.toFixed(2):0,F.sweat,F.mask||"",F.fangs?1:0,F.snore??"",F.tired?1:0].join("|");S!==_0&&(_0=S,qa(Db,Jc,Z0,F),Na.needsUpdate=!0);let b=M&&e-E.deadAt>1.4?1:0;E.plant=Pt(E.plant,b,b?1.3:4,n),qi.visible=E.plant>.01,Oa.visible=qi.visible;let D=E.plant<1?1-Math.pow(1-E.plant,3):1;if(qi.scale.setScalar(Math.max(.001,D*(i==="baby"?.75:1))),qi.rotation.z=Math.sin(e*1.4)*.05+Math.sin(e*18)*.12*E.plantWiggle,Oa.scale.setScalar(Math.max(.001,D)),t==="low"&&e>E.nextZ&&(E.nextZ=e+1.3,ft.getWorldPosition(Ve),Rt("z",Ve.clone().add(new v(.55,.45,.1)),{v:new v(.12,.35,0),size:.18,life:2.2,grow:.4,wob:.3})),t==="critical"&&e>E.nextSpark&&(E.nextSpark=e+fe(.4,1.4),Rm(6),Math.random()<.4&&ye.zap()),G.mood==="cheer"&&!i0()&&t!=="dead"&&e>E.nextCheer&&(E.nextCheer=e+.9,ft.getWorldPosition(Ve),th(Ve.clone().add(new v(0,.6,0)),1,1.4)),G._held==="coffee"&&e>(E.nextSteam||0)){E.nextSteam=e+.5;let T=Et.get("coffee");T&&ri(T)&&(T.getWorldPosition(Ve),Rt("glow",Ve.clone().add(new v(fe(-.02,.02),.17,0)),{v:new v(fe(-.03,.03),.18,0),size:.07,life:1.8,grow:1.2,wob:.2,color:13358561}))}E.sparkle-=n,E.sparkle<=0&&(E.sparkle=.35,Et.forEach(T=>{if(T.visible&&T.userData.sparkle&&ri(T)){let N=new ki().setFromObject(T);N.isEmpty()||Rt("star",new v(fe(N.min.x,N.max.x),fe(N.min.y,N.max.y),N.max.z+.02),{size:fe(.05,.1),life:.5,add:!0})}}));let L=xf().id==="black"&&!M;if(hf.intensity=Pt(hf.intensity,M?.6:.85,3,n),Pa.color.lerp(M?I0.set("#94a3b8"):I0.set("#7dd3fc"),1-Math.exp(-3*n)),Pa.intensity=Pt(Pa.intensity,L?2.6:1.7,3,n),fs.intensity=Pt(fs.intensity,M?1.7:2.3,3,n),Y0.color.lerp(M?L0.set("#64748b"):L0.set(rf()==="#000000"?"#34d399":rf()),1-Math.exp(-3*n)),bf.classList.toggle("dead",M),Tt.background=M?cf.dead:cf.live,Zc.scale.setScalar(E.scale*(1-Math.min(.5,_t.position.y))),om.forEach(T=>T.fn(e,n)),_t.updateMatrixWorld(!0),Im){let T=performance.now();E.kit==="bench"&&R.benchPress||YM();let N=performance.now();VM(),Rc.arms+=N-T,Rc.settle+=performance.now()-N,Rc.frames++}let V=G.wear;V.glasses==="foundershades"&&!M&&sm.step(n),Er.visible=V.hat==="foundercap"&&!M&&!E.kit,Er.visible&&(Er.userData.step(n),Er.material.opacity=(t==="ok"?.7:.3)*(.92+Math.sin(e*2.3)*.08)),Gb(n),Xb(n)}var wM=new ge,TM=new ge,AM=new ge,RM=new ge,I0=new ge,L0=new ge,CM=new ge,go=new ge,Ga=5;function zf(){let n=bf.getBoundingClientRect(),e=Math.max(1,n.width),t=Math.max(1,n.height);Rn.setSize(e,t,!1),cn.aspect=e/t;let i=Math.tan(oc.degToRad(cn.fov/2)),s=1.9/i,r=1.25/(i*cn.aspect),o=Math.max(s,r),a=cn.position.clone().sub(Yt.target),l=a.length();a.setLength(l*(o/Ga)),cn.position.copy(Yt.target).add(a),Ga=o,Yt.minDistance=o*.5,Yt.maxDistance=o*1.7,cn.updateProjectionMatrix(),ni&&(ni.setPixelRatio(Rn.getPixelRatio()),ni.setSize(e,t)),Qn&&(Qn.setPixelRatio(Rn.getPixelRatio()),Qn.setSize(e,t)),E.paused&&Lc()}new ResizeObserver(zf).observe(bf);var PM={hat:"head",glasses:"head",top:"body",neck:"body",bag:"body",hand:"body",watch:"body",back:"back"},At={on:!1,t:0,fromT:new v,toT:new v,from:new wi,to:new wi};function zo(n){if(Pm=n||"all",Oo=0,Zi)return;kt(G.life)==="baby"&&n!=="all"&&(n="head");let t=new v,i=new wi().setFromVector3(cn.position.clone().sub(Yt.target)),s=1,r=Math.abs(i.theta)>1.1?.3*Math.sign(i.theta||1):i.theta,o=1.42;n==="head"?(ft.getWorldPosition(t),t.y+=.04,s=.64):n==="body"?(Ci.getWorldPosition(t),t.y+=.08,s=.56,o=1.4):n==="back"?(Ci.getWorldPosition(t),t.y+=.26,s=.86,r=2.45,o=1.32):(t.set(0,.9,0),r=.18,o=1.45),At.fromT.copy(Yt.target),At.toT.copy(t),At.from.copy(i),At.to.set(Ga*s,o,r);let a=At.to.theta-At.from.theta;for(;a>Math.PI;)a-=Math.PI*2;for(;a<-Math.PI;)a+=Math.PI*2;At.to.theta=At.from.theta+a,At.t=0,At.on=!0}function IM(n){if(Oo&&E.t>Oo&&zo(Pm),!At.on)return;At.t=Math.min(1,At.t+n/.9);let e=At.t<.5?2*At.t*At.t:1-Math.pow(-2*At.t+2,2)/2;Yt.target.lerpVectors(At.fromT,At.toT,e);let t=new wi(qt(At.from.radius,At.to.radius,e),qt(At.from.phi,At.to.phi,e),qt(At.from.theta,At.to.theta,e));cn.position.copy(Yt.target).add(new v().setFromSpherical(t)),At.t>=1&&(At.on=!1)}var Pm="all",Oo=0;Vn.addEventListener("pointerdown",()=>{At.on=!1,Oo=0});Vn.addEventListener("pointerup",()=>{Oo=E.t+5});function Ro(n,e,t){let i=Math.abs(n.x)-(e[0]-t),s=Math.abs(n.y)-(e[1]-t),r=Math.abs(n.z)-(e[2]-t),o=Math.max(i,0),a=Math.max(s,0),l=Math.max(r,0);return Math.sqrt(o*o+a*a+l*l)+Math.min(Math.max(i,Math.max(s,r)),0)-t}function Ca(n,e,t,i){let s=Math.abs(n.x)-(e[0]-t),r=Math.abs(n.y)-(e[1]-t),o=Math.abs(n.z)-(e[2]-t),a=Math.max(s,0),l=Math.max(r,0),c=Math.max(o,0),h=Math.sqrt(a*a+l*l+c*c);return h>1e-9?i.set(Math.sign(n.x)*a/h,Math.sign(n.y)*l/h,Math.sign(n.z)*c/h):s>=r&&s>=o?i.set(n.x<0?-1:1,0,0):r>=o?i.set(0,n.y<0?-1:1,0):i.set(0,0,n.z<0?-1:1),h+Math.min(Math.max(s,r,o),0)-t}function af(n,e,t,i){i.set(n.x,n.y-Lt(n.y,-t/2,t/2),n.z);let s=i.length();return s>1e-9?i.divideScalar(s):i.set(1,0,0),s-e}function Tc(n,e,t){let i=n.length();return i>1e-9?t.copy(n).divideScalar(i):t.set(0,1,0),i-e}var LM=(n,e,t)=>Math.hypot(n.x,n.y-Lt(n.y,-t/2,t/2),n.z)-e,$n=(n,e,t,i,s)=>({name:n,m:e,d:t,br:i,side:s,inv:new bt,k:1,c:new v,r:0}),ti={head:Object.assign($n("head",jc,(n,e)=>Ca(n,_i,Hn,e),.98),{under:n=>D0(n,_i,Hn)}),babyHead:Object.assign($n("head",j0,(n,e)=>Ca(n,Ua,Lo,e),.93),{under:n=>D0(n,Ua,Lo)}),body:$n("body",Ci,(n,e)=>Ca(n,It,zt,e),.63),top:$n("top",rt,(n,e)=>n.y<(Do-jt)/rt.scale.y?(e.set(0,-1,0),9):Ca(n,It,zt,e),.63),ears:Qc.map(n=>$n("ear",n,(e,t)=>Tc(e,.135,t),.135)),legs:Hs.flatMap(n=>[$n("leg",n.children[0],(e,t)=>af(e,.1,.14,t),.17),$n("leg",n.children[1],(e,t)=>Tc(e,.12,t),.12)]),arms:[Ut,pt].map((n,e)=>{let t=e?"R":"L";return[$n("upper",n.upper,(i,s)=>(Vc.copy(i).y+=.03,af(Vc,.074,.06,s)),.11,t),$n("fore",n.fore,(i,s)=>af(i,.068,.1,s),.12,t),$n("hand",n.palm,(i,s)=>Tc(i,1,s),1,t)]})};function D0(n,e,t){let i=Math.max(Math.abs(n.x)-(e[0]-t),0),s=Math.max(Math.abs(n.z)-(e[2]-t),0),r=t*t-i*i-s*s;return r>0?-(e[1]-t)-Math.sqrt(r):null}ti.top.lip=(n,e)=>Ca(n,It,zt,e);var Wi=(n,e)=>Math.hypot(n[e],n[e+1],n[e+2]);function Yi(n){n.inv.copy(n.m.matrixWorld).invert();let e=n.m.matrixWorld.elements;return n.k=Math.min(Wi(e,0),Wi(e,4),Wi(e,8)),n.c.setFromMatrixPosition(n.m.matrixWorld),n.r=n.br*Math.max(Wi(e,0),Wi(e,4),Wi(e,8)),n}function oh(n,e,t=.02){return n.geometry.boundingSphere||n.geometry.computeBoundingSphere(),Os.copy(n.geometry.boundingSphere).applyMatrix4(n.matrixWorld),e.filter(i=>i.c.distanceTo(Os.center)<i.r+Os.radius+t)}function Of(){if(kt()==="baby")return[Yi(ti.babyHead)];let n=[ti.head,ti.body];return rt.visible&&n.push(ti.top),ti.ears.forEach(e=>{e.m.visible&&n.push(e)}),n.concat(ti.legs).map(Yi)}var Vc=new v,Ot=new v,ii=new v,DM=new v,Vt=new v,ks=new v,UM=new v,ls=new v,Kn=new v,Ac=new v,Da=new v,Gc=new bt,U0=new bt,NM=new rn,N0=new rn,Os=new Rs,Bs=.006,Mr=.008,Im=!0,Rc={arms:0,settle:0,frames:0};function Ff(n,e,t){let i=!1;for(let s=0;s<8;s++){let r=!1;for(let o of e){if(o.c.distanceToSquared(n)>(o.r+t)*(o.r+t))continue;Ot.copy(n).applyMatrix4(o.inv);let a=o.d(Ot,ii)*o.k;if(a>=t)continue;if(o.under&&a<0&&zM(n,e))return i;let l=o.under&&s<4&&Ot.y<0?o.under(Ot):null;l!==null?Ot.y=l-t/o.k-1e-4:Ot.addScaledVector(ii,(t-a)/o.k+1e-4),n.copy(Ot).applyMatrix4(o.m.matrixWorld),r=!0}if(!r)break;i=!0}return i}function zM(n,e){for(let t of e)if((t.name==="body"||t.name==="top")&&(Vc.copy(n).applyMatrix4(t.inv),t.d(Vc,DM)<0))return!0;return!1}function zn(n){let e=n.geometry;return e.computeBoundingSphere(),e.boundingSphere.radius+=.25,n.userData.soft={rest:Float32Array.from(e.attributes.position.array),restN:Float32Array.from(e.attributes.normal.array)},n}var Sa=n=>(n.userData.firm=!0,n),lf=Array.from({length:24},()=>new bt),OM=[],z0=[],FM=n=>{let e=new ki;for(let t=0;t<n.length;t+=3)e.expandByPoint(Ot.set(n[t],n[t+1],n[t+2]));return[0,1,2,3,4,5,6,7].map(t=>[t&1?e.max.x:e.min.x,t&2?e.max.y:e.min.y,t&4?e.max.z:e.min.z])};function kM(n,e){let t=n.userData.soft,i=n.geometry.attributes.position;t.live&&t.rest.set(i.array),e=oh(n,e,Bs);let s=t.live?"live":(rt.visible?G.wear.top+rt.scale.x:"bare")+":"+Math.round(yt.round*10)+":"+Math.round(yt.buff*10);t.key!==s&&(t.key=s,t.dressed=Float32Array.from(t.rest),t.live||BM(n,t,e),t.fresh=!0);let r=t.live?t.rest:t.dressed,o=!t.live&&(t.moved||t.fresh);e.forEach((h,u)=>lf[u].multiplyMatrices(h.inv,n.matrixWorld));let a=t.cache||(t.cache=new Map),l=OM;(t.fresh||t.live)&&(a.clear(),t.corners=FM(r)),e.forEach((h,u)=>{let f=lf[u],d=f.elements,g=a.get(h),y=0;if(g){let p=g.ref.elements;for(let[m,x,_]of t.corners)y=Math.max(y,Math.hypot((d[0]-p[0])*m+(d[4]-p[4])*x+(d[8]-p[8])*_+d[12]-p[12],(d[1]-p[1])*m+(d[5]-p[5])*x+(d[9]-p[9])*_+d[13]-p[13],(d[2]-p[2])*m+(d[6]-p[6])*x+(d[10]-p[10])*_+d[14]-p[14]))}if(!g||y>.03){g||(g={ref:new bt,d0:new Float32Array(i.count)},a.set(h,g)),g.ref.copy(f),y=0;let p=h.lip||h.d;for(let m=0;m<i.count;m++){let x=r[m*3],_=r[m*3+1],M=r[m*3+2];g.d0[m]=p(Ot.set(d[0]*x+d[4]*_+d[8]*M+d[12],d[1]*x+d[5]*_+d[9]*M+d[13],d[2]*x+d[6]*_+d[10]*M+d[14]),ii)}}l[u]=y,z0[u]=g.d0}),Gc.copy(n.matrixWorld).invert();let c=0;for(let h=0;h<i.count;h++){let u=r[h*3],f=r[h*3+1],d=r[h*3+2],g=!1;for(let y=0;y<e.length&&!g;y++){if(z0[y][h]-l[y]>=Bs/e[y].k)continue;let p=lf[y].elements;Ot.set(p[0]*u+p[4]*f+p[8]*d+p[12],p[1]*u+p[5]*f+p[9]*d+p[13],p[2]*u+p[6]*f+p[10]*d+p[14]),g=e[y].d(Ot,ii)*e[y].k<Bs}g&&Ff(Vt.set(u,f,d).applyMatrix4(n.matrixWorld),e,Bs)?(c++,Vt.applyMatrix4(Gc),i.setXYZ(h,Vt.x,Vt.y,Vt.z)):o&&i.setXYZ(h,u,f,d)}(c||o)&&(i.needsUpdate=!0),(t.fresh||Math.abs(c-(t.shaded||0))>i.count*.02||o&&!c||t.live&&c)&&(c||t.dressedBent?n.geometry.computeVertexNormals():t.live||(n.geometry.attributes.normal.array.set(t.restN),n.geometry.attributes.normal.needsUpdate=!0),t.shaded=c),t.moved=c>0,t.fresh=!1}function BM(n,e,t){let i=e.dressed,s=t.filter(r=>r.name==="body"||r.name==="top");Gc.copy(n.matrixWorld).invert(),e.dressedBent=!1;for(let r=0;r<i.length;r+=3)Vt.set(i[r],i[r+1],i[r+2]).applyMatrix4(n.matrixWorld),Ff(Vt,s,Bs*1.5)&&(Vt.applyMatrix4(Gc),i[r]=Vt.x,i[r+1]=Vt.y,i[r+2]=Vt.z,e.dressedBent=!0)}function kf(n,e,t,i=1,s=0){return n.traverseVisible(r=>{if(!r.isMesh||!r.userData.part)return;let o=oh(r,e,t);if(!o.length)return;let a=r.geometry.attributes.position,l=a.count>900?i*2:i;for(let c=0;c<a.count;c+=l){Vt.fromBufferAttribute(a,c).applyMatrix4(r.matrixWorld);for(let h of o){Ot.copy(Vt).applyMatrix4(h.inv);let u=h.d(Ot,ii)*h.k-t;u<s&&(s=u,Ac.copy(Vt),Da.copy(Ot).addScaledVector(ii,-u/h.k+1e-4).applyMatrix4(h.m.matrixWorld).sub(Vt))}}}),s}function Lm(n,e,t=Bs){let i=!0;return n.traverseVisible(s=>{if(!(!i||!s.isMesh)){s.geometry.boundingSphere||s.geometry.computeBoundingSphere(),Os.copy(s.geometry.boundingSphere).applyMatrix4(s.matrixWorld);for(let r of e)if(!(r.c.distanceTo(Os.center)>r.r+Os.radius+t)&&(Ot.copy(Os.center).applyMatrix4(r.inv),r.d(Ot,ii)*r.k-Os.radius<t)){i=!1;return}}}),i}function HM(n,e){let t=(rt.visible?G.wear.top+rt.scale.x:"bare")+":"+Math.round(yt.round*10);if(n.userData.firmKey!==t){let i=n.matrix.clone();O0(n,e.filter(s=>s.name==="body"||s.name==="top"),Bs*1.5),n.userData.dress=n.matrix.clone().multiply(i.clone().invert()),n.matrix.copy(i),n.userData.firmKey=t}n.matrix.premultiply(n.userData.dress),n.matrixWorldNeedsUpdate=!0,n.updateMatrixWorld(!0),!Lm(n,e)&&O0(n,e)}function O0(n,e,t=Bs){if(n.isMesh&&n.geometry.type==="SphereGeometry"){let i=n.geometry.parameters.radius*Math.max(Wi(n.matrixWorld.elements,0),Wi(n.matrixWorld.elements,4),Wi(n.matrixWorld.elements,8));Vt.setFromMatrixPosition(n.matrixWorld),ks.copy(Vt),Ff(Vt,e,t+i)&&(ls.copy(ks),Kn.copy(Vt),n.parent.worldToLocal(ls),n.parent.worldToLocal(Kn),Kn.sub(ls),n.matrix.premultiply(U0.makeTranslation(Kn.x,Kn.y,Kn.z)),n.matrixWorldNeedsUpdate=!0,n.updateMatrixWorld(!0));return}for(let i=0;i<4;i++){if(n.updateMatrixWorld(!0),kf(n,e,t)===0)return;ls.setFromMatrixPosition(n.matrixWorld),Kn.copy(ls).add(Da),n.parent.worldToLocal(ls),n.parent.worldToLocal(Kn),Kn.sub(ls),n.matrix.premultiply(U0.makeTranslation(Kn.x,Kn.y,Kn.z)),n.matrixWorldNeedsUpdate=!0}n.updateMatrixWorld(!0)}function VM(){let n=null;Et.forEach(e=>{!e.userData.fits||!ri(e)||(n||(n=Of(),kt()!=="baby"&&ti.arms.forEach(t=>t.forEach(i=>n.push(Yi(i))))),e.traverseVisible(t=>{t.userData.soft&&kM(t,n)}),e.traverseVisible(t=>{t.userData.firm&&HM(t,n)}))})}var GM=[["upper",-.06,.074],["fore",-.05,.068],["fore",0,.068],["fore",.05,.068],["palm",0,.09]],gf=[];function WM(){gf.length=0;let n=(e,t)=>e.traverse(i=>{i.isMesh&&i.userData.part==="item"&&!i.userData.soft&&ri(i)&&!(t===null&&XM(i))&&gf.push({m:i,owner:t})});Et.forEach((e,t)=>{if(!e.parent||!e.visible)return;let i=t.split("@")[0];n(e,i===G._held?"L":G.wear.watch===i?"R":null)}),[ih,Ba,sh,Ai].forEach(e=>{e.visible&&n(e,null)}),n(ds[0],"L"),n(ds[1],"R"),n(Gi,"R"),Ws.visible&&n(Ws,null)}var XM=n=>{for(let e=n;e;e=e.parent)if(e.userData.firm)return!0;return!1},Co=[];function F0(n,e,t){Co.length=0;let i=(r,o)=>Co.push([r.clone(),o.clone()]),s=ti.arms[e==="L"?0:1].map(Yi);for(let[r,o,a]of GM){let l=n[r];ks.set(0,o,0).applyMatrix4(l.matrixWorld);let c=a*Wi((r==="palm"?n.hand:l).matrixWorld.elements,0);for(let h of t){Ot.copy(ks).applyMatrix4(h.inv);let u=h.d(Ot,ii)*h.k-c-Mr;u<0&&i(ks,Vt.copy(Ot).add(ii).applyMatrix4(h.m.matrixWorld).sub(ks).setLength(-u))}}for(let{m:r,owner:o}of gf){if(o===e){if(Lm(r,t,Mr))continue;kf(r,t,Mr,r.geometry.attributes.position.count>400?2:1)<0&&i(Ac,Da);continue}if(o)continue;let a=oh(r,s,Mr);if(!a.length)continue;let l=r.geometry.attributes.position,c=l.count>900?3:l.count>300?2:1,h=0;for(let u=0;u<l.count;u+=c){Vt.fromBufferAttribute(l,u).applyMatrix4(r.matrixWorld);for(let f of a){Ot.copy(Vt).applyMatrix4(f.inv);let d=f.d(Ot,ii)*f.k-Mr;d<h&&(h=d,Ac.copy(Vt),Da.copy(Ot).add(ii).applyMatrix4(f.m.matrixWorld).sub(Vt).setLength(d))}}h<0&&i(Ac,Da)}return Co.length}var k0=new v,yr=new v;function qM(n){n.g.getWorldPosition(ls),yr.set(0,0,0);let e=0;for(let[i,s]of Co){let r=Kn.copy(i).sub(ls),o=r.lengthSq();if(o<1e-6)continue;let a=UM.copy(s).addScaledVector(r,-r.dot(s)/o),l=a.length();if(l<1e-6)continue;let c=Math.atan2(l,Math.sqrt(o));k0.crossVectors(r,a).setLength(c),yr.add(k0),e=Math.max(e,c)}let t=yr.length();t<1e-6||(t>e*1.2?yr.setLength(e*1.2):yr.multiplyScalar(1.2),n.g.parent.getWorldQuaternion(N0),ks.copy(yr).normalize().applyQuaternion(N0.invert()),n.g.quaternion.premultiply(NM.setFromAxisAngle(ks,yr.length())),n.g.updateMatrixWorld(!0))}function Cc(){[Ut,pt].forEach(n=>{C0.copy(n.g.quaternion).multiply(n.elbow.quaternion).invert(),n.handUp.quaternion.copy(SM).slerp(C0,n.upright)})}function YM(){if(kt()==="baby")return;let n=Of();WM();let e=G.wear.watch&&Et.get(G.wear.watch);if(e&&ri(e)){let t=[Yi(ti.arms[1][0])];for(let i=0;i<10&&(pt.g.updateMatrixWorld(!0),Yi(t[0]),kf(e,t,Mr)<0);i++)pt.elbow.rotation.x*=.88,pt.elbow.rotation.z*=.88}[[Ut,"L"],[pt,"R"]].forEach(([t,i])=>{for(let r=0;r<8&&(t.g.updateMatrixWorld(!0),Cc(),t.g.updateMatrixWorld(!0),!!F0(t,i,n));r++)qM(t);let s=()=>(t.g.updateMatrixWorld(!0),Cc(),t.g.updateMatrixWorld(!0),F0(t,i,n),Co.reduce((r,[,o])=>r+Math.max(0,o.length()-(Mr-.004)),0));for(let r=0,o=Co.length?s():0;r<4&&o>0;r++){let a=t.elbow.rotation.x,l=t.elbow.rotation.z,c=o,h=a,u=l;for(let f of[.88,1.12]){t.elbow.rotation.set(a*f,0,l*f);let d=s();d<c&&(c=d,h=a*f,u=l*f)}if(t.elbow.rotation.set(h,0,u),c>=o)break;o=c}}),Cc()}var ZM=.04;function Dm(n=["hand"],e={}){_t.updateMatrixWorld(!0);let t=n==="all",i=e.tol??.004,s=kt()==="baby",r=Of().slice();if((e.arms||t)&&!s&&ti.arms.forEach(u=>u.forEach(f=>r.push(Yi(f)))),e.hand){let u=Ut;r.push(Yi($n("palm",u.palm,(f,d)=>Tc(f,1,d)))),u.fingers.children.forEach((f,d)=>{let{radius:g,tube:y,arc:p}=f.geometry.parameters;r.push(Yi($n("finger"+d,f,m=>{let x=Math.atan2(m.y,m.x);return x<0&&(x+=Math.PI*2),x<=p?Math.hypot(Math.hypot(m.x,m.y)-g,m.z)-y:Math.min(Math.hypot(m.x-g,m.y,m.z),Math.hypot(m.x-g*Math.cos(p),m.y-g*Math.sin(p),m.z))-y})))}),r.push(Yi($n("thumb",u.thumb.children[0],f=>LM(f,.024,.036))))}let o=s?[]:[ti.body,...rt.visible?[ti.top]:[]],a=[];t?(Et.forEach((u,f)=>{u.parent&&ri(u)&&a.push([f.split("@")[0],u])}),[...Object.values(qs).flat(),...ds,Ws,Gi].forEach(u=>{ri(u)&&a.push([u.name,u])}),s||[Ut,pt].forEach((u,f)=>a.push([(rt.visible?"sleeve":"arm")+(f?"R":"L"),u.fore,f?"R":"L"],[f?"handR":"handL",u.palm,f?"R":"L"]))):n.forEach(u=>{let f=G.wear[u],d=f&&eh(u,f);d&&Et.has(d)&&a.push([f,Et.get(d)])}),(e.objects||[]).forEach((u,f)=>a.push([u.name||"object"+f,u]));let l=[],c=new v,h={};for(let[u,f,d]of a){if(!ri(f))continue;let g=null;f.traverseVisible(y=>{if(!y.isMesh||!y.geometry||!y.geometry.attributes.position||!d&&!y.userData.part)return;let p=y.geometry.attributes.position;for(let m of oh(y,r,.01))if(!(d&&(m.side||m.name==="palm"||m.name.startsWith("finger")||m.name==="thumb"))&&!(u===G._held&&m.side==="L"&&m.name==="hand")&&!((u==="barbell"||u.startsWith("dumbbell"))&&m.name==="hand")&&!(u==="burger"&&m.side==="R"&&m.name==="hand"))for(let x=0;x<p.count;x++){c.fromBufferAttribute(p,x).applyMatrix4(y.matrixWorld),Ot.copy(c).applyMatrix4(m.inv);let _=m.d(Ot,ii)*m.k;e.gaps&&_<(h[m.name]??9)&&(h[m.name]=_),!(_>=-i||g&&_>=g.depth)&&(u==="barbell"&&m.name==="fore"&&_>-.012||m.name==="head"&&o.some(M=>(Ot.copy(c).applyMatrix4(M.inv),M.d(Ot,ii)*M.k<(y.userData.underHead?ZM:0)))||(g={item:u,part:m.name+(m.side||""),depth:+_.toFixed(3)}))}}),g&&l.push(g)}return e.gaps?{out:l,gaps:Object.fromEntries(Object.entries(h).map(([u,f])=>[u,+f.toFixed(3)]))}:l}function JM(n={}){let e={slim:{round:0,buff:0},round:{round:1,buff:0},strong:{round:0,buff:1},roundstrong:{round:1,buff:1}},t=[["happy",{}],["wave",{}],["cheer",{mood:"cheer"}],["angry",{mood:"angry"}],["worried",{mood:"worried"}],["low",{life:"low"}],["critical",{life:"critical"}],["glitch",{life:"glitch"}],["dead",{life:"dead"}]],i=y=>Xc[y].map(p=>p.id),s=[null,...i("top")],r=[null,...i("hand")],o=(y,p)=>y[(p%y.length+y.length)%y.length],a=(y,p)=>({top:s[y%s.length],neck:p<7?i("neck")[p]:null,back:o(i("back"),p+y),bag:o(i("bag"),p+2*y),hat:o(i("hat"),p+y),glasses:o(i("glasses"),p+y),watch:o(i("watch"),p),hand:r[(p+y)%r.length]}),l={stage:G.stage,life:G.life,mood:G.mood,look:{colour:G.colour,led:G.led,face:G.face,wear:{...G.wear}},body:{...G.body}},c=new Map,h=0,u=y=>{h++;for(let p of Dm("all",{tol:n.tol})){let m=p.item+"|"+p.part,x=c.get(m);!x||p.depth<x.depth?c.set(m,{...p,n:(x?x.n:0)+1,at:y}):x.n++}},f=(y,p,m,x={})=>{ms(!0),Dc({stage:p,life:"ok",mood:"happy",...x},!0),Wa({wear:y},{quiet:!0}),ka(e[m],!0),E.nextIdle=1e9,E.wave=0},d=n.stages||["kid","teen","grown"],g=n.bodies||Object.keys(e);if(n.poses!==!1)for(let y=0;y<s.length;y++)for(let p=0;p<8;p++)for(let m of d)for(let x of g)for(let[_,M]of t){let U=a(y,p);f(U,m,x,M),_==="wave"&&(E.wave=1.4),xo(1.2),u({wear:U,stage:m,body:x,pose:_})}if(n.actions!==!1){let y={drink:"matcha",coin:"coin",balloon:"balloon",phone:"phone",icecream:"icecream",piggy:"piggy",receipt:"receipt"};for(let p of n.actionNames||Object.keys(Pi))for(let m=0;m<(n.outfits??12);m++)for(let x of d)for(let _ of n.actionBodies||["slim","round","roundstrong"]){let M=a(m,m%8),U=Oc[p];if(U&&(M.hand=U==="drink"?["matcha","boba","coffee"][m%3]:y[U]),f(M,x,_),xo(.6),!!yn(p,!0)){for(let I=0;R.name===p&&I<Pi[p].dur+.01;I+=n.step||.2)xo(n.step||.2),u({wear:M,stage:x,body:_,action:p,t:+I.toFixed(1)});ms(!0),xo(.2)}}}if(n.baby!==!1)for(let y of[null,...i("hat")])for(let p of[null,...i("glasses")])for(let[m,x]of t)f({hat:y,glasses:p},"baby","slim",x),xo(1.2),u({wear:{hat:y,glasses:p},stage:"baby",pose:m});return f(l.look.wear,l.stage,"slim",{life:l.life,mood:l.mood}),Wa(l.look,{quiet:!0}),ka(l.body,!0),{checks:h,clips:[...c.values()].sort((y,p)=>y.depth-p.depth)}}function xo(n,e=1/30){for(let t=0;t<n;t+=e)E.t+=e,Cm(e)}function Wa(n,e={}){if(!n||typeof n!="object")return;let t=JSON.stringify({c:G.colour,l:G.led,f:G.face,w:G.wear});if(Ic.some(s=>s.id===n.colour)&&(G.colour=n.colour),Po.some(s=>s.id===n.led)&&(G.led=n.led),_f.some(s=>s.id===n.face)&&(G.face=n.face),n.wear&&typeof n.wear=="object"){let s={...vf};for(let[r]of Wc){let o=n.wear[r];o&&(Xc[r]||[]).some(a=>a.id===o)&&(s[r]=o)}G.wear=s}let i=t!==JSON.stringify({c:G.colour,l:G.led,f:G.face,w:G.wear});if(Xs(),i&&!e.quiet){if(E.bounceV+=.8,xn("star",6),ye.pick(),e.slot&&setTimeout(()=>zo(PM[e.slot]||"all"),60),e.slot&&G.wear[e.slot]&&G.life==="ok"&&kt()!=="baby"){let s=e.slot==="hand"&&Cn[G.wear.hand]?Cn[G.wear.hand].kind:null,r={drink:"sip",coin:"flip",balloon:"tug",phone:"selfie",icecream:"lick",piggy:"shake",receipt:"read"}[s];setTimeout(()=>yn(r||(e.slot==="watch"?"wrist":"admire"),!0),700)}G.wear.back==="jetpack"&&e.slot==="back"&&ye.whoosh(),e.kind==="led"&&(E.flash=1),e.kind==="face"&&(E.squint=0,E.idleFaceT=0)}}var B0={buy:()=>{ye.coin(),setTimeout(()=>ye.up(),120),xn("star",18),E.bounceV+=1.4,E.spin=1,Uc(3)},earn:n=>{ye.coin(),Uc(Math.min(6,Math.max(1,Math.round((n&&n.points||10)/10)))),n&&n.points&&ym("+"+n.points),E.bounceV+=1,E.squint=.8},cheer:()=>{let n=G.mood;G.mood="cheer",ye.up(),xn("star",12),setTimeout(()=>{G.mood==="cheer"&&(G.mood=n==="cheer"?"happy":n)},2600)},wave:()=>{E.wave=1.4,ye.giggle()},spin:()=>{E.spin=1,E.dizzy=1.4,ye.whoosh(),setTimeout(()=>ye.giggle(),500)},surprise:()=>{E.spin=1,xn("star",14),ye.up(),E.bounceV+=1.3},dance:()=>yn("dance",!0),cross:()=>yn("stomp",!0),munch:()=>yn("munch",!0),buzz:()=>yn("buzz",!0),flex:()=>yn("flex",!0),gym:n=>yn(n&&n.workout&&qs[n.workout]?n.workout:"gym",!0),bags:()=>{E.bounceV+=.6,ye.thud()},act:n=>n&&yn(n.action,!0),shake:()=>{E.bounceV+=.5,$e(300,.12,{type:"triangle",vol:.05,slide:.7})}};function Pc(n){if(!(!n||typeof n!="object"))switch(n.type){case"init":On=null,Number.isFinite(n.wokeAt)&&(ps=n.wokeAt),n.body&&ka(n.body,!0),typeof n.sound=="boolean"&&(wc=n.sound),n.status&&Dc(n.status,!0),Wa(n.look,{quiet:!0}),n.focus&&zo(n.focus);break;case"look":Wa(n.look,n);break;case"status":Dc(n.status||{},!!n.quiet);break;case"body":ka(n.body,!!n.quiet);break;case"sizeReveal":qb(n);break;case"reducedMotion":Zi=!!n.on;break;case"focus":zo(n.kind||"all");break;case"fx":!On&&B0[n.name]&&(Ha()&&ms(!0),B0[n.name](n));break;case"clock":Mm=Number.isInteger(n.hour)&&n.hour>=0&&n.hour<24?n.hour:null,zc=0;break;case"bedtime":Number.isFinite(n.wokeAt)&&(ps=n.wokeAt,Ha()&&Em()&&ms(!0)),n.asleep===!0?Lf(!!n.instant):n.asleep===!1&&Df();break;case"sound":wc=!!n.on,wc&&ye.pick();break;case"pause":if(n.on)E.paused=!0,E.pausedAt=performance.now();else if(E.paused){E.paused=!1;let e=performance.now()-(E.pausedAt||0);Bc=performance.now(),Hc||(Hc=requestAnimationFrame(Nf)),e>8e3&&G.life==="ok"&&kt()!=="baby"&&!No()&&setTimeout(()=>{No()||yn("hello",!0)},400),zc=0}break;case"touch":dm();break;case"faceThumbs":{let e=(Po.find(r=>r.id===n.led)||Po[0]).hex,t={},i=document.createElement("canvas");i.width=192,i.height=130;let s=i.getContext("2d");for(let r of _f)qa(s,i.width,i.height,{expr:r.id,col:e,glow:.9,t:1.3}),t[r.id]=i.toDataURL("image/png");Gn("faceThumbs",{led:n.led,thumbs:t});break}default:}}var Um=n=>{let e=n&&n.data;if(typeof e=="string")try{e=JSON.parse(e)}catch{return}Pc(e)};window.addEventListener("message",Um);document.addEventListener("message",Um);window.StashScene={handle:Pc,catalogue:{SHELLS:Ic,LEDS:Po,FACES:_f,SLOTS:Wc,ITEMS:Xc,BABY_OK:V0,HIDES_ANTENNA:G0},drawFace:qa,ledHex:Io,state:G,debug:{clipReport:Dm,clipSweep:JM,fit:n=>{Im=!!n},fitMs:Rc,simulate:xo,anim:E,faceParams:gm,setStatus:Dc,setLookFromHost:Wa,focusOn:zo,built:Et,act:R,startAction:n=>yn(n,!0),render:()=>Lc(),ACTIONS:Pi,sleep:n=>Lf(!!n),wake:()=>Df(),morning:()=>wm(),setHour:n=>Pc({type:"clock",hour:n}),inBed:()=>No(),bedKit:si,sleepMask:gn,GRIPS:Cn,NEEDS:Oc,gymProps:Ar,WORKOUT_KIT:qs,dumbbells:ds,headShell:jc,body:Ci,shirt:rt,hemPlane:Ia,torso:_n,root:_t,legs:Hs,lowestY:Ao,footY:mf,jackMotion:xm,setBody:ka,bodyNow:yt,armL:Ut,armR:pt,setGrip:vn,applyLook:Xs,poseTarget:mm,bloom:n=>(n||(ni=null,Qn=null),!!ni),pause:n=>Pc({type:"pause",on:!!n}),cam:()=>({pos:cn.position.toArray().map(n=>+n.toFixed(2)),target:Yt.target.toArray().map(n=>+n.toFixed(2)),baseDist:Ga,min:Yt.minDistance}),camAt:(n="all",e=1,t=.25,i=1.4)=>{let s={handL:Ut.hand,handR:pt.hand,head:ft,body:Ci,all:_t}[n]||_t;Oo=0,At.on=!1,Yt.minDistance=.05,Tt.updateMatrixWorld(!0);let r=new v;s.getWorldPosition(r),n==="all"&&r.set(0,.9,0),Yt.target.copy(r),cn.position.copy(r).add(new v().setFromSpherical(new wi(Ga*e,i,t))),cn.lookAt(r),cn.updateMatrixWorld(),Lc()}}};var KM=()=>{Xs(),zf(),Hc=requestAnimationFrame(n=>{Bc=n,Nf(n)})};KM();Gn("booted");})();
