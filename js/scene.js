// The live dot matrix in the dark panels. A lit 3D scene (server hall, GPU
// board, chip, bits, laptops) is rendered, then redrawn as a grid of dots whose
// size follows the light. Dots switch on in a wave, swell around the pointer
// and ripple on a click. Cold is idle hardware, orange is work.
// Plain WebGL2, no dependencies.
//
//   <section data-scene3d="gpu"><div class="stage"></div>…text…</section>
//
// The camera drifts, leans towards the pointer and moves in as the page scrolls. Scenes off screen are
// not drawn, reduced motion gets a still frame, and without WebGL2 the panel is
// plain dark with its text.
(() => {
  const roots = [...document.querySelectorAll('[data-scene3d]')];
  if (!roots.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- maths (doubles on the CPU, floats only at upload) ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
  const axis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
  const turn = (q, v) => { const r = qmul(qmul(q, [...v, 0]), qinv(q)); return [r[0], r[1], r[2]]; };
  const rigid = (q, t, s = 1) => { const x = turn(q, [s, 0, 0]), y = turn(q, [0, s, 0]), z = turn(q, [0, 0, s]); return [...x, 0, ...y, 0, ...z, 0, ...t, 1]; };
  const seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };


  // ---------- the worlds, built from boxes ----------
  // A box is x y z, half sizes, material, seed, heat, tilt.
  const M = { rack: 0, lamp: 1, board: 2, metal: 3, dark: 4, gold: 5, block: 6, bit: 7, silicon: 8, screen: 9, tray: 10, glow: 11 };
  const make = {
    hall() {
      const b = [], r = seeded(7), aisle = 3.8;
      for (let row = -5; row <= 5; row++) for (let side = -1; side <= 1; side += 2) for (let i = -26; i <= 9; i++) {
        const x = row * aisle + side * 1.3, z = i * 0.66 - 0.2;
        if (row === 0 && side === 1 && i === -7) { b.push([x + 0.0, 1.1, z, 0.42, 1.1, 0.31, M.rack, 0.5, 1, 0]); continue; }
        b.push([x, 1.1, z, 0.42, 1.1, 0.31, M.rack, r(), r() < 0.46 ? 0.55 + r() * 0.45 : 0, 0]);
      }
      for (let row = -5; row <= 5; row++) {
        for (let i = -8; i <= 2; i++) b.push([row * aisle, 2.92, i * 2.2, 0.05, 0.015, 0.92, M.lamp, r(), 0, 0]);
        b.push([row * aisle + 1.3, 2.5, -5.6, 0.2, 0.03, 12, M.dark, r(), 0, 0], [row * aisle - 1.3, 2.5, -5.6, 0.2, 0.03, 12, M.dark, r(), 0, 0]);
      }
      return b;
    },
    gpu() {
      const b = [], r = seeded(21), put = (...a) => b.push(a);
      put(0, -0.14, 0, 9, 0.05, 9, M.tray, 0, 0, 0);
      put(0, 0, 0, 1.5, 0.035, 1.12, M.board, 0, 0, 0);
      put(0, 0.05, 0, 0.8, 0.018, 0.68, M.dark, 0, 0, 0);
      put(0, 0.085, 0, 0.72, 0.02, 0.6, M.silicon, 0.2, 0, 0);
      put(0, 0.13, 0, 0.36, 0.03, 0.46, M.silicon, 0.9, 1, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(s * 0.54, 0.128, -0.405 + i * 0.27, 0.13, 0.03, 0.115, M.metal, r(), 0, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { put(s * 1.03, 0.095, -0.88 + i * 0.16, 0.085, 0.06, 0.066, M.metal, r(), 0, 0); put(s * 1.22, 0.07, -0.88 + i * 0.16, 0.05, 0.035, 0.05, M.dark, r(), 0, 0); put(s * 1.34, 0.055, -0.88 + i * 0.16, 0.022, 0.02, 0.03, M.gold, r(), 0, 0); }
      for (const s of [-1, 1]) for (let i = 0; i < 22; i++) for (let k = 0; k < 3; k++) if (r() < 0.86) put(-0.84 + i * 0.08, 0.05, s * (0.75 + k * 0.075), 0.022, 0.016, 0.014, r() < 0.3 ? M.gold : M.dark, r(), 0, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 48; i++) put(-0.9 + i * 0.0383, 0.04, s * 1.05, 0.011, 0.012, 0.045, M.gold, r(), 0, 0);
      for (const x of [-1, 1]) for (const z of [-1, 1]) put(x * 1.4, 0.05, z * 1.02, 0.05, 0.03, 0.05, M.metal, r(), 0, 0);
      // its neighbours in the tray, out of the light
      for (const [x, z, h] of [[-3.5, 0, 0], [3.5, 0, 0.5], [0, -2.75, 0.6], [-3.5, -2.75, 0], [3.5, -2.75, 0], [0, 2.75, 0], [3.5, 2.75, 0.4], [-3.5, 2.75, 0]]) {
        put(x, 0, z, 1.5, 0.035, 1.12, M.board, r(), 0, 0); put(x, 0.32, z, 1.25, 0.26, 0.96, M.dark, 0.5, 0, 0);
        for (let i = 0; i < 22; i++) put(x - 1.18 + i * 0.1124, 0.62, z, 0.014, 0.14, 0.94, M.metal, r(), 0, 0);
        if (h) put(x + 1.1, 0.4, z + 0.965, 0.05, 0.012, 0.006, M.glow, r(), h, 0);
      }
      return b;
    },
    die() {
      const b = [], r = seeded(5);
      b.push([0, -0.06, 0, 7, 0.05, 7, M.tray, 1, 0, 0], [0, -0.012, 0, 1.12, 0.012, 1.42, M.silicon, 0.4, 0, 0]);
      for (let cx = 0; cx < 6; cx++) for (let cz = 0; cz < 8; cz++) {
        const x0 = -0.93 + cx * 0.372, z0 = -1.225 + cz * 0.35, spine = cz === 3 || cz === 4, on = r() < 0.3 ? 0.5 + r() * 0.5 : 0;
        const cut = (x, z, w, d, n) => {
          if (n > 0 && r() < 0.94) { const k = 0.35 + r() * 0.3; if (w > d) { cut(x - w * (1 - k), z, w * k, d, n - 1); cut(x + w * k, z, w * (1 - k), d, n - 1); } else { cut(x, z - d * (1 - k), w, d * k, n - 1); cut(x, z + d * k, w, d * (1 - k), n - 1); } return; }
          const h = 0.006 + r() ** 2.4 * (spine ? 0.022 : 0.05); b.push([x, h, z, w - 0.0022, h, d - 0.0022, M.block, r(), r() < 0.5 ? on : 0, 0]);
        };
        cut(x0, z0, 0.168, 0.156, 6);
      }
      for (const s of [-1, 1]) for (let i = 0; i < 60; i++) b.push([s * 1.085, 0.004, -1.37 + i * 0.0464, 0.012, 0.006, 0.014, M.gold, r(), 0, 0]);
      b.push([0.007, 0.05, 0.007, 0.028, 0.05, 0.028, M.block, 0.5, 1, 0]);
      return b;
    },
    bits() {
      const b = [], r = seeded(12);
      b.push([0, -0.7, 0, 80, 0.1, 80, M.tray, 1, 0, 0]);
      for (let x = -30; x <= 30; x++) for (let z = -24; z <= 24; z++) if (x || z) b.push([x, -0.25 + r() * 0.05, z, 0.44, 0.22, 0.44, M.bit, Math.floor(r() * 2) * 0.5 + r() * 0.4, 0, 0]);
      b.push([0, 0.42, 0, 0.44, 0.22, 0.44, M.bit, 0.7, 1, 0]);
      return b;
    },
    laptops() {
      const b = [[0, -0.09, 0, 14, 0.05, 14, M.tray, 1, 0, 0]], r = seeded(3);
      for (const s of [-1, 1]) {
        const x = s * 1.32;
        b.push([x, 0, 0, 1.12, 0.035, 0.78, M.metal, r(), 0, 0], [x, 0.04, 0.42, 0.34, 0.004, 0.2, M.dark, r(), 0, 0]);
        for (let i = 0; i < 14; i++) for (let k = 0; k < 5; k++) b.push([x - 0.94 + i * 0.1446, 0.045, -0.56 + k * 0.15, 0.062, 0.012, 0.062, M.dark, r(), 0, 0]);
        b.push([x, 0.755, -0.98, 1.12, 0.74, 0.018, M.metal, r(), 0, -0.26], [x, 0.757, -0.96, 1.07, 0.69, 0.008, M.screen, 0.3 + s * 0.2, 1, -0.26]);
      }
      return b;
    },
  };

  const deg = Math.PI / 180;
  // aim, yaw and pitch in degrees, distance, then where the aim lands on screen.
  const SHOT = {
    hall: { t: [-0.1, 1.25, -6], yaw: -2.5, pitch: 1.2, d: 7.2, at: [0.36, 0.08], up: 0.16 },
    gpu: { t: [0, 0.05, 0], yaw: 33, pitch: 36, d: 5.1, at: [0.24, 0.18] },
    die: { t: [0, 0, 0], yaw: 38, pitch: 25, d: 2.75, at: [0.22, 0.2] },
    bits: { t: [0, 0, 0], yaw: -28, pitch: 31, d: 12, at: [0.26, 0.16] },
    laptops: { t: [0, 0.5, -0.3], yaw: -20, pitch: 17, d: 8.2, at: [0.44, -0.04], up: 0.34 },
    skyline: { t: [0, 0.02, 0.1], yaw: 38, pitch: 13, d: 2.3, at: [0.1, -0.2], up: 0.2, world: 'die' },
  };
  for (const k in SHOT) { const s = SHOT[k]; s.world = s.world || k; }
  const pose = (s) => ({ t: s.t, q: qmul(axis(0, 1, 0, s.yaw * deg), axis(1, 0, 0, -s.pitch * deg)), d: s.d });

  // ---------- shaders ----------
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
  const COMMON = `
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
const vec3 HOT=vec3(1.,.105,.012);const vec3 COLD=vec3(.74,.85,.95);
// A dark studio: a wide soft box above, a cold strip to one side, warm spill low behind.
vec3 studio(vec3 d,float r){
  float w=mix(.04,.55,r);
  vec3 c=COLD*.028*(1.2+d.y);
  c+=COLD*1.25*smoothstep(.8-w*.6,.8+w*.6,d.y)*smoothstep(-.5,.55,d.x*.8+d.z*.6);
  c+=COLD*.8*exp(-pow((d.x*.74-d.z*.67-.62)/(.09+w*.55),2.))*smoothstep(-.25,.35,d.y);
  c+=HOT*.34*exp(-pow((d.x*.8+d.z*.45+.85)/(.14+w*.5),2.))*smoothstep(.75,.0,abs(d.y-.12));
  return c;
}`;
  const SRC = {
    box: [`layout(location=0) in vec3 aV;layout(location=1) in vec3 aN;layout(location=2) in vec3 iP;layout(location=3) in vec3 iS;layout(location=4) in vec4 iM;
uniform mat4 uV,uPr;uniform float uFlip,uTime;out vec3 vL,vN,vW,vView;flat out vec3 vS;flat out vec4 vM;
void main(){vec3 l=aV*iS,n=aN;float a=iM.w;if(a!=0.){float c=cos(a),s=sin(a);l=vec3(l.x,c*l.y-s*l.z,s*l.y+c*l.z);n=vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);}
vec3 w=iP+l;if(iM.x>6.5&&iM.x<7.5&&iM.z>.5)w.y+=.1*sin(uTime*1.6);w.y*=uFlip;n.y*=uFlip;vL=aV*iS;vN=n;vW=w;vS=iS;vM=iM;vec4 v=uV*vec4(w,1.);vView=v.xyz;gl_Position=uPr*v;}`,
`in vec3 vL,vN,vW,vView;flat in vec3 vS;flat in vec4 vM;uniform mat4 uV;uniform vec3 uEye;uniform float uFade,uTime,uKind,uFlip,uOn,uFar;out vec4 o;
${COMMON}
float line(float d,float w){float f=fwidth(d)+1e-6;return 1.-smoothstep(w,w+f*1.3,d);}
void main(){
  if(uFade<.999&&ign(gl_FragCoord.xy+floor(mod(uTime*60.,64.))*5.588)>uFade)discard;
  int m=int(vM.x+.5);float seed=vM.y,heat=vM.z*uOn;vec3 N=normalize(vN),V=normalize(uEye-vW),an=abs(normalize(cross(dFdx(vL),dFdy(vL))));
  vec3 q=vS-abs(vL);vec2 e2;vec2 uv;vec2 hs;
  if(an.y>.7){e2=q.xz;uv=vL.xz;hs=vS.xz;}else if(an.x>.7){e2=q.zy;uv=vec2(vL.z,vL.y);hs=vS.zy;}else{e2=q.xy;uv=vL.xy;hs=vS.xy;}
  bool top=an.y>.7&&vL.y>0.;float edge=min(e2.x,e2.y);
  vec3 base=vec3(.05),emit=vec3(0);float rough=.5,metal=0.,ao=1.,rim=1.;
  float dist=length(uEye-vW);
  if(m==0){ // rack: ten drawers a side, vents, a status light, heat if it is working
    base=vec3(.021,.024,.026);rough=.42;metal=.35;
    if(an.x>.7){vec2 p=(uv+hs)/(2.*hs);float n=11.;float row=floor(p.y*n);vec2 c=vec2(p.x,fract(p.y*n));float id=h21(vec2(row,seed*91.));
      float px=fwidth(p.y*n);float in_=smoothstep(.05,.05+px,c.y)*smoothstep(.95,.95-px,c.y)*step(.05,c.x)*step(c.x,.95);
      float detail=smoothstep(.45,.12,px);
      vec2 g=vec2(c.x*34.,c.y*7.);float hole=smoothstep(.42,.3,length(fract(g)-.5))*step(.12,c.x)*step(c.x,.72)*step(.2,c.y)*step(c.y,.82);
      base=mix(vec3(.004),mix(vec3(.05,.056,.06),vec3(.09,.1,.105),step(.5,id)),in_);rough=mix(.8,.34,in_);metal=in_*.8;
      base*=1.-.9*hole*detail-.35*(1.-detail)*step(.12,c.x)*step(c.x,.72);
      float busy=step(1.-heat*.8,id)*step(.001,heat);float blink=.55+.45*step(.35,h21(vec2(floor(uTime*(3.+id*5.)),row+seed*7.)));
      float led=in_*smoothstep(.022,.012,abs(c.x-.86))*smoothstep(.3,.24,abs(c.y-.5));
      emit+=mix(COLD*.5*step(.3,id),HOT*7.*blink,busy)*led;
      emit+=busy*HOT*(1.5*hole*detail+.8*(1.-detail)*step(.12,c.x)*step(c.x,.72))*in_*(.7+.3*sin(uTime*1.3+id*20.));
      emit+=busy*HOT*.05*in_;
    }
  }else if(m==1){emit=COLD*3.2*uOn;}
  else if(m==2){ // board: solder mask with traces under it
    base=vec3(.008,.011,.012);rough=.3;metal=.1;
    if(top){vec2 p=uv*17.;p=vec2(p.x+.5*p.y*step(.5,h21(floor(p/6.))),p.y);float t=line(abs(fract(p.x)-.5),.07)*step(.35,h21(vec2(floor(p.x),floor(p.y/5.))));
      float t2=line(abs(fract(uv.y*21.)-.5),.06)*step(.6,h21(vec2(floor(uv.y*21.),floor(uv.x*3.))));
      base=mix(base,vec3(.04,.052,.055),max(t,t2)*smoothstep(9.,4.,dist));vec2 v=fract(uv*8.5)-.5;base=mix(base,vec3(.3,.2,.09),line(length(v),.055)*step(.72,h21(floor(uv*8.5)+3.)));
      float pulse=t*pow(fract(uTime*.35-abs(uv.y)*.9+h11(floor(p.x))),18.)*step(abs(uv.x),1.)*step(.02,abs(uv.x));emit+=HOT*2.2*pulse*uOn*step(seed,.001);}
  }else if(m==3){base=mix(vec3(.42,.44,.46),vec3(.56,.58,.6),seed);rough=.27;metal=1.;if(top)rough+=.06*sin(uv.x*900.)*smoothstep(4.,2.,dist);}
  else if(m==4){base=vec3(.016,.017,.018);rough=.45;metal=.1;}
  else if(m==5){base=vec3(.95,.66,.3)*.75;rough=.3;metal=1.;}
  else if(m==6){ // blocks on the die
    base=mix(vec3(.05,.058,.064),vec3(.19,.21,.225),seed*seed);rough=.26;metal=.9;
    if(top){vec2 g=fract(uv*mix(150.,260.,seed))-.5;float l=max(line(abs(g.x),.09),line(abs(g.y),.09))*smoothstep(3.4,1.2,dist);base*=1.-.5*l;
      float k=heat*(.5+.5*sin(uTime*(.7+seed*1.7)+seed*40.));emit+=HOT*(1.5*k*k+.02*heat)*(1.-.45*l);}
    else{float up=(vL.y+vS.y)/(2.*vS.y);ao=mix(.25,1.,up);emit+=HOT*heat*.35*up*up;}
    vec2 s=vW.xz;float lane=line(min(abs(fract((s.x+1.116)/.372)-.0),1.),.03);emit+=vec3(0)*lane;
  }else if(m==7){ // a bit
    base=mix(vec3(.045,.05,.054),vec3(.075,.082,.088),fract(seed*7.3));rough=.36;metal=.55;float one=step(.5,seed);
    if(top){vec2 p=uv/hs.x;float z=abs(length(p*vec2(1.45,1.))-.5);float g=one>.5?max(step(abs(p.x),.085)*step(abs(p.y),.56),step(abs(p.x+.13),.13)*step(abs(p.y+.45),.09)):smoothstep(.1,.08,z);
      float wave=smoothstep(.9,1.,sin(length(vW.xz)*.55-uTime*1.4));
      base=mix(base,vec3(.55,.6,.64),g*.8);emit+=COLD*g*(.05+.5*wave)*(1.-heat);emit+=heat*mix(HOT*2.6,vec3(.02),g);if(heat>.5)base=vec3(.1,.02,.005);}
    else{emit+=heat*HOT*1.5;ao=mix(.2,1.,(vL.y+vS.y)/(2.*vS.y));}
  }else if(m==8){ // polished silicon with a floorplan showing through
    base=vec3(.09,.1,.115);rough=.12;metal=1.;
    if(top){vec2 p=uv*vec2(8.3,8.7);vec2 c=fract(p),i=floor(p);float l=max(line(abs(c.x-.5)-.46,.0),0.);float bl=h21(i+floor(c*vec2(4.,3.))*.37);
      float gap=max(1.-smoothstep(.02,.035,min(c.x,1.-c.x)),1.-smoothstep(.02,.035,min(c.y,1.-c.y)));base*=mix(.55,1.25,bl)*(1.-.6*gap);
      float a=dot(N,V);base*=.75+.5*cos(6.2831*(a*1.2+vec3(.0,.12,.24)+bl*.1));
      if(heat>.0){float k=step(.55,h21(i+7.))*(.5+.5*sin(uTime*1.1+h21(i)*20.));emit+=HOT*(1.25*k*(.35+.65*bl)*(1.-gap)+.12);}}
    else if(heat>0.)emit+=HOT*.5;
  }else if(m==9){base=vec3(.006);rough=.2;if(vL.z>0.){vec2 p=(uv+hs)/(2.*hs);float n=15.,row=floor((1.-p.y)*n);float w=.12+.62*h21(vec2(row,seed*30.));float g=step(.07,p.x)*step(p.x,.07+w)*smoothstep(.2,.26,fract(p.y*n))*smoothstep(.62,.56,fract(p.y*n));float cur=mod(floor(uTime*3.+seed*9.),n);
      float shown=step(row,cur);emit+=g*shown*(row==cur||mod(row,5.)==2.?HOT*2.6:COLD*.7);emit+=COLD*.012;}}
  else if(m==10){base=vec3(.017,.019,.02);rough=mix(.36,.5,seed);metal=.4;rim=0.;}
  else if(m==11){emit=HOT*9.*heat;}
  // light
  float bev=line(edge,clamp(min(hs.x,hs.y)*.022,0.,.012))*rim;
  vec3 F0=mix(vec3(.04),base,metal);vec3 R=reflect(-V,N);{vec3 lp=vW;if(uKind<1.5)lp=vec3(vW.x*.3,vW.y*.3-.5,mod(vW.z,4.)*.2-.3);else if(uKind>3.5&&uKind<4.5)lp*=.07;else if(uKind>2.5&&uKind<3.5)lp*=.62;else lp*=.34;R=normalize(R+lp*vec3(1.,0.,1.)*.9);}float nv=clamp(dot(N,V),0.,1.);
  vec3 F=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  float key=clamp(dot(N,normalize(vec3(.45,.8,.35))),0.,1.);
  vec3 c=base*(1.-metal*.8)*(COLD*(.5*key+.07*(1.+N.y)))+F*studio(R,rough);
  c+=bev*COLD*(.012+.085*max(N.y,0.)*key+.03*key)*mix(.5,1.,metal);
  c*=ao;
  // warm light thrown by the working parts
  if(uKind<1.5){float a=0.;vec3 p=vW;p.y*=uFlip;vec2 d=vec2(p.x-.88,p.z+4.82);a=exp(-dot(d,d)*.35);c+=HOT*base*a*2.5;vec3 cl=vec3(mod(vW.x+1.9,3.8)-1.9,vW.y-2.9,0.);c+=COLD*base*1.6/(1.+dot(cl,cl)*1.2);}
  else if(uKind<2.5){float a=1./(1.+dot(vW.xz,vW.xz)*3.5+max(0.,vW.y-.1)*4.);c+=HOT*(base*2.2+.004)*a*uOn*(1.-.5*N.y);}
  else if(uKind<4.5&&uKind>3.5){float a=1./(1.+dot(vW.xz,vW.xz)*.55);c+=HOT*(base*3.2)*a*uOn;}
  // depth
  float fog=1.-exp(-pow(dist/uFar,2.6));c=mix(c,vec3(.0042,.0048,.0052),clamp(fog,0.,1.));emit*=1.-fog*.86;
  c+=emit;if(uFlip<0.)c*=.55*exp(vW.y*.85);
  o=vec4(c,1.);}`],
    floor: [`uniform mat4 uV,uPr;out vec3 vW;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vW=vec3(p.x*42.,0.,p.y*42.);gl_Position=uPr*uV*vec4(vW,1.);}`,
`in vec3 vW;uniform vec3 uEye;uniform float uFade,uTime,uFar;out vec4 o;${COMMON}
void main(){vec2 g=vW.xz/.62;vec2 f=abs(fract(g)-.5);float w=fwidth(g.x)+fwidth(g.y);float l=smoothstep(.5-.012-w,.5-.004,max(f.x,f.y))*smoothstep(1.2,.2,w);vec3 V=normalize(uEye-vW);float fr=pow(1.-max(V.y,0.),4.);
float dist=length(uEye-vW);float fog=1.-exp(-pow(dist/uFar,2.6));vec3 c=vec3(.007,.008,.0088)-l*.004;float a=mix(.86,.4,fr);a=mix(a,1.,fog);o=vec4(mix(c,vec3(.0042,.0048,.0052),fog),a*uFade);if(ign(gl_FragCoord.xy)>uFade)discard;}`],
    copy: [`out vec2 vU;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,0.,1.);}`,
`in vec2 vU;uniform sampler2D uT;uniform vec2 uPix;uniform float uMode;out vec4 o;
void main(){vec3 c=vec3(0);if(uMode<.5){ // down, 13 taps
  c+=texture(uT,vU).rgb*.125;for(int i=0;i<4;i++){vec2 s=vec2(i&1,i>>1)*2.-1.;c+=texture(uT,vU+s*uPix).rgb*.125;c+=texture(uT,vU+s*uPix*2.).rgb*.03125;}
  c+=(texture(uT,vU+vec2(2,0)*uPix).rgb+texture(uT,vU-vec2(2,0)*uPix).rgb+texture(uT,vU+vec2(0,2)*uPix).rgb+texture(uT,vU-vec2(0,2)*uPix).rgb)*.0625;c=min(c,vec3(24.));}
  else{for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uT,vU+vec2(x,y)*uPix).rgb*float((2-abs(x))*(2-abs(y)))/16.;}
o=vec4(c,1.);}`],
    grade: [`out vec2 vU;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,0.,1.);}`,
`in vec2 vU;uniform sampler2D uT,uB;uniform float uTime,uTall,uCell,uOn,uHeat;uniform vec2 uSize,uSpot;uniform vec3 uTap;out vec4 o;
float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float bayer(vec2 p){p=mod(p,4.);float a=0.;for(int i=0;i<2;i++){vec2 q=mod(p,2.);a=a*4.+(q.x==q.y?(q.x>.5?1.:0.):(q.x>.5?2.:3.));p=floor(p/2.);}return (a+.5)/16.;}
void main(){
  vec2 px=gl_FragCoord.xy,id=floor(px/uCell),mid=(id+.5)*uCell,at=mid/uSize,f=abs(px-mid)/uCell;vec2 k=.25*uCell/uSize;
  vec3 c=.25*(texture(uT,at+k).rgb+texture(uT,at-k).rgb+texture(uT,at+vec2(k.x,-k.y)).rgb+texture(uT,at+vec2(-k.x,k.y)).rgb);vec3 b=texture(uB,at).rgb;
  c=mix(c,b,.06)+max(b-.03,0.)*.05;
  // pointer: the matrix swells and warms around it; a click sends a ring out
  float d=length((mid-uSpot)/uSize.y),near=exp(-d*d*46.)*uHeat;float ring=uTap.z<0.?0.:exp(-pow((length((mid-uTap.xy)/uSize.y)-uTap.z*.9)*15.,2.))*exp(-uTap.z*1.9);
  // a slow band of light keeps travelling through the hall
  float sweep=exp(-pow(fract(uTime*.055-at.x*.6-at.y*.25)*7.-1.2,2.));
  float gain=1.+near*2.2+ring*3.+sweep*.4;c*=1.6*gain;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);float l=clamp(dot(c,vec3(.3,.5,.2)),0.,1.);l=pow(l,.62);
  // text side stays quiet
  float quiet=uTall>.5?(1.-smoothstep(.36,.66,at.y)):(1.-smoothstep(.27,.64,at.x));l*=1.-quiet*.9;
  // six sizes with an ordered dither between them, like ink on a plate
  float s=floor(l*6.+bayer(id))/6.;s=max(s,(near*.3+ring*.6)*.6);
  float wave=smoothstep(0.,.16,uOn*1.35-(length((at-vec2(.78,.45))*vec2(uSize.x/uSize.y,1.))*.55+h(id)*.14));
  float r=mix(.075,.44,s)*wave;float e=max(f.x,f.y),aa=.7/uCell;float dotm=smoothstep(r+aa,r-aa,e)*step(.001,wave);
  vec3 hue=c/max(max(c.r,max(c.g,c.b)),.001);float warm=smoothstep(.08,.45,hue.r-hue.b);
  vec3 ink=mix(mix(vec3(.13,.16,.19),vec3(.83,.9,.95),s),mix(vec3(.42,.09,.01),mix(vec3(1.,.27,.05),vec3(1.,.78,.6),smoothstep(.75,1.,s)),smoothstep(0.,.5,s)),max(warm,clamp(near*1.2+ring,0.,1.)*.85));
  vec3 bg=vec3(.028,.033,.037)+b*.02*(1.-quiet);
  vec3 g=mix(bg,ink*(s<.01?.42*(1.-quiet*.5):1.),dotm);
  o=vec4(g,1.);}`],
  };

  class Scene {
    constructor(root) {
      this.root = root; this.stage = root.querySelector('.stage'); this.shot = SHOT[root.dataset.scene3d]; this.awake = false;
    }
    // A closed panel sleeps; its context is made the first time it is needed.
    ready() { const p = this.root.closest('.fan > article'); return !p || p.classList.contains('on'); }
    wake() {
      const root = this.root; this.awake = true;
      const cv = this.canvas = document.createElement('canvas'), gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) { root.classList.add('no-gl'); return; }
      this.hdr = !!gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
      this.stage.prepend(cv); root.classList.add('has-gl');
      this.mouse = [0, 0]; this.lean = [0, 0]; this.scale = 1; this.slow = 0; this.spot = [-9, -9]; this.heat = 0; this.on = still ? 1 : 0;
      try { this.setup(); } catch (e) { console.warn('scene:', e.message); cv.remove(); root.classList.remove('has-gl'); root.classList.add('no-gl'); this.gl = null; return; }
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); this.W = 0; this.fit(); });
      new ResizeObserver(() => this.fit()).observe(this.stage);
      root.addEventListener('pointerleave', () => { this.over = false; });
      root.addEventListener('pointerdown', (e) => { if (still || e.target.closest('a,button,input')) return; const r = this.stage.getBoundingClientRect(); this.tap = [(e.clientX - r.left) / r.width * this.W, (1 - (e.clientY - r.top) / r.height) * this.H, performance.now()]; });
      if (matchMedia('(hover: hover)').matches) root.addEventListener('pointermove', (e) => { const r = this.stage.getBoundingClientRect(); this.mouse = [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; this.over = true; });
      this.fit();
    }
    program([vs, fs]) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, HEAD + s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
      return { p, u };
    }
    use(prog, vals) {
      const gl = this.gl; gl.useProgram(prog.p);
      for (const k in vals) { const u = prog.u[k]; if (!u) continue; const v = vals[k]; if (u[1] === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u[0], false, v); else if (u[1] === gl.FLOAT_VEC3) gl.uniform3fv(u[0], v); else if (u[1] === gl.FLOAT_VEC2) gl.uniform2fv(u[0], v); else if (u[1] === gl.SAMPLER_2D) gl.uniform1i(u[0], v); else gl.uniform1f(u[0], v); }
    }
    setup() {
      const gl = this.gl; this.prog = {}; for (const k in SRC) this.prog[k] = this.program(SRC[k]); this.empty = gl.createVertexArray(); this.worlds = {};
      const v = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const u = (a + 1) % 3, w = (a + 2) % 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s; p[u] = i * s; p[w] = j; n[a] = s; v.push(...p, ...n); } }
      this.cube = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.cube); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    world(name) {
      if (this.worlds[name]) return this.worlds[name];
      const gl = this.gl, b = make[name](), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cube); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.flat()), gl.STATIC_DRAW);
      for (const [i, n, o] of [[2, 3, 0], [3, 3, 12], [4, 4, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null); return (this.worlds[name] = { vao, n: b.length });
    }
    fit() {
      const gl = this.gl; if (!gl || this.lost) return; const w = this.stage.clientWidth, h = this.stage.clientHeight; if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 1.75) * this.scale, W = Math.round(w * dpr), H = Math.round(h * dpr); this.tall = w < 700; this.asp = w / h; this.cell = Math.max(3, Math.round((this.tall ? 3 : Number(this.root.dataset.cell) || 5) * dpr));
      if (W === this.W && H === this.H) return; this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H;
      for (const o of this.junk || []) o(); this.junk = [];
      const F = this.hdr ? gl.RGBA16F : gl.RGBA8, T = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      const target = (tw, th) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, F, tw, th, 0, gl.RGBA, T, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.junk.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(f); }); return { t, f, w: tw, h: th }; };
      const part = Math.min(1, 3.4 / this.cell), RW = this.RW = Math.max(2, Math.round(W * part)), RH = this.RH = Math.max(2, Math.round(H * part)); // about three pixels a dot
      this.flat = target(RW, RH); this.chain = []; for (let i = 0, a = RW, b = RH; i < 6 && b > 12; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.chain.push(target(a, b)); }
      const n = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, F, gl.SAMPLES)[0] || 0), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); this.ms = gl.createFramebuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, F, RW, RH); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, RW, RH);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      const ms = this.ms; this.junk.push(() => { gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); gl.deleteFramebuffer(ms); });
      this.dirty = true;
    }
    draw(now, dt) {
      const gl = this.gl; if (!gl || this.lost || !this.W) return false;
      if (still && !this.dirty) return false; this.dirty = false;
      const S = this.shot, name = S.world, T = still ? 14 : now / 1000 + 14, cam = pose(S), drift = still ? 0 : 1;
      this.first = this.first || now; this.on = still ? 1 : Math.min(1, (now - this.first) / 2200); const born = 1 - (1 - this.on) ** 4;
      for (const i of [0, 1]) this.lean[i] = mix(this.lean[i], still ? 0 : this.mouse[i], 1 - Math.exp(-dt * 3));
      cam.d *= (this.tall ? 1.22 : clamp(1.6 / this.asp, 0.94, 1.25)) * (1 + (1 - born) * 0.35);
      const box = this.root.getBoundingClientRect(), gone = still ? 0 : clamp(-box.top / Math.max(1, box.height)); this.push = mix(this.push || 0, gone, 1 - Math.exp(-dt * 6));
      if (name === 'hall') cam.t = [cam.t[0], cam.t[1], cam.t[2] - Math.sin(T * 0.09 - 1.26) * 2.1 * drift - this.push * 5 + (1 - born) * 3]; else cam.d *= 1 - this.push * 0.22;
      cam.q = qmul(qmul(axis(0, 1, 0, this.lean[0] * -0.07 + Math.sin(T * 0.13) * 0.06 * drift * (name === 'hall' ? 0.3 : 1) - (1 - born) * (name === 'hall' ? 0 : 0.35)), cam.q), axis(1, 0, 0, this.lean[1] * 0.035 + Math.sin(T * 0.17) * 0.01 * drift));
      const off = this.tall ? [0, S.up ?? 0.42] : S.at;
      this.heat = mix(this.heat, this.over && !still ? 1 : 0, 1 - Math.exp(-dt * 5)); { const s = [(this.mouse[0] + 1) / 2 * this.W, (this.mouse[1] + 1) / 2 * this.H]; this.spot = this.heat < 0.02 ? s : this.spot.map((v, i) => mix(v, s[i], 1 - Math.exp(-dt * 9))); }
      const tan = Math.tan(17 * deg) * (this.tall ? 1.25 : 1), tx = tan * this.asp, ty = tan;
      const project = (nr, fr) => [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, -off[0], -off[1], (fr + nr) / (nr - fr), -1, 0, 0, 2 * fr * nr / (nr - fr), 0];
      const inv = qinv(cam.q), V = mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -cam.d, 1], mul(rigid(inv, [0, 0, 0]), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -cam.t[0], -cam.t[1], -cam.t[2], 1]));
      const eye = turn(cam.q, [0, 0, cam.d]).map((v, j) => v + cam.t[j]);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.RW, this.RH); gl.clearColor(0.0042, 0.0048, 0.0052, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
      const e = eye, d = cam.d, v = V, on = this.on, fade = 1;
      {
        const w = this.world(name), kind = { hall: 1, gpu: 2, die: 3, bits: 4, laptops: 5 }[name], far = Math.max({ hall: 17, gpu: 8.4, die: 4.6, bits: 24, laptops: 13 }[name], d * 1.75), P = project(Math.max(d * 0.02, 1e-4), d * 4 + 60);
        const vals = { uV: v, uPr: P, uEye: e, uFade: fade, uTime: T, uKind: kind, uFlip: 1, uOn: on, uFar: far };
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
        if (name === 'hall') { gl.bindVertexArray(w.vao); this.use(this.prog.box, { ...vals, uFlip: -1 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, w.n); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.empty); this.use(this.prog.floor, vals); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); }
        gl.bindVertexArray(w.vao); this.use(this.prog.box, vals); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, w.n);
      }
      gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.f); gl.blitFramebuffer(0, 0, this.RW, this.RH, 0, 0, this.RW, this.RH, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      // bloom
      gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0); const pass = (from, to, mode) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.bindTexture(gl.TEXTURE_2D, from.t); this.use(this.prog.copy, { uT: 0, uMode: mode, uPix: [1 / from.w, 1 / from.h] }); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      let from = this.flat; for (const c of this.chain) { pass(from, c, 0); from = c; } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let j = this.chain.length - 1; j > 0; j--) pass(this.chain[j], this.chain[j - 1], 1); gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H); gl.bindTexture(gl.TEXTURE_2D, this.flat.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.chain[0].t);
      this.use(this.prog.grade, { uT: 0, uB: 1, uTime: T, uTall: this.tall ? 1 : 0, uSize: [this.W, this.H], uCell: this.cell, uOn: this.on * (1 - smooth(0.3, 1, this.push)), uHeat: this.heat, uSpot: this.spot, uTap: this.tap ? [this.tap[0], this.tap[1], (now - this.tap[2]) / 1000] : [0, 0, -1] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
      return true;
    }
  }

  const all = roots.map((r) => new Scene(r)); const seen = new Set(); let last = 0;
  const io = new IntersectionObserver((es) => es.forEach((e) => { const d = all.find((x) => x.root === e.target); if (e.isIntersecting) seen.add(d); else seen.delete(d); }), { rootMargin: '10% 0px' }); roots.forEach((r) => io.observe(r));
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), gap = now - last; last = now;
    if (!document.hidden) for (const d of seen) { if (!d.ready()) { d.first = 0; continue; } if (!d.awake) d.wake(); const drew = d.draw(now, dt); // a slow card gets fewer pixels, not fewer frames
      if (drew && !still && gap < 400 && d.on >= 1) { d.slow = mix(d.slow, gap, 0.04); if (d.slow > 26 && d.scale > 0.5) { d.scale *= 0.82; d.slow = 14; d.fit(); } } }
    requestAnimationFrame(frame);
  };
  for (const d of all) if (d.ready() && d.root.getBoundingClientRect().top < innerHeight) d.wake();
  requestAnimationFrame(frame);
  window.__scenes = all;
})();
