// Real photographs, with live words on the screens in them. WebGL2, no libraries.
function makeStage(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const VS = `#version 300 es
in vec2 p;out vec2 U;void main(){U=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const NOISE = `
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}`;
  // the photograph, the words on its screens, and lamps that breathe
  const FS = `#version 300 es
precision highp float;in vec2 U;out vec4 o;uniform sampler2D uP,uT;uniform vec4 uV;uniform vec2 uM;uniform float uTime,uLit,uHide,uSoft,uAsp;uniform int uN;uniform vec4 uO[3],uA[3];uniform vec3 uInk;${NOISE}
void main(){
  vec2 q=vec2(U.x,1.-U.y)*uV.zw+uV.xy; q-=uM*(.003+.013*smoothstep(.35,1.,q.y)); vec2 c=clamp(q,.001,.999);
  vec3 a=texture(uP,c).rgb; a=pow(a,vec3(2.2)); float l=max(a.r,max(a.g,a.b));
  a*=1.+smoothstep(.3,.95,l)*(ns(vec2(c.x*7.+3.,uTime*.55+c.y*3.))-.45)*.8; a*=1.+l*.45;
  vec2 e=smoothstep(vec2(0.),vec2(.14,.12),q)*smoothstep(vec2(0.),vec2(.14,.12),1.-q); vec2 out2=step(vec2(0.),q)*step(q,vec2(1.)); bool in1=uV.x>=-.0005&&uV.y>=-.0005&&uV.x+uV.z<=1.0005&&uV.y+uV.w<=1.0005; if(!in1)a*=e.x*e.y*out2.x*out2.y;
  float w=0.; vec3 bar=vec3(0.);float solid=0.;
  for(int i=0;i<uN;i++){ vec2 d=c-uO[i].xy; float k=uA[i].x*uA[i].w-uA[i].y*uA[i].z; vec2 s=vec2(d.x*uA[i].w-d.y*uA[i].z,d.y*uA[i].x-d.x*uA[i].y)/k+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)continue; vec4 t=uSoft>0.?(textureLod(uT,s,uSoft)*2.+textureLod(uT,s+.004,uSoft)+textureLod(uT,s-.004,uSoft))/4.:texture(uT,s); float hide=1.; if(uHide>0.){vec3 g=textureLod(uP,c,2.5).rgb*255.; hide=smoothstep(3.,10.,g.b-g.r);} t*=hide*uO[i].z; bar+=pow(t.rgb,vec3(2.2)); solid=max(solid,t.a); }
  float white=smoothstep(.55,.95,dot(bar,vec3(.333)));
  a=mix(a,bar,solid*.96); w=white;
  o=vec4(mix(a,uInk*.92,w*.92),w);
}`;
  // light spilling off the words and lamps
  const HS = `#version 300 es
precision highp float;in vec2 U;out vec4 o;uniform sampler2D uC;uniform vec2 uS;uniform float uRay;
void main(){float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));vec2 g=(uS-U)/34.,w=U+g*j;float k=1.;vec3 a=vec3(0.);
  for(int i=0;i<34;i++){vec4 t=textureLod(uC,w,2.2);a+=(max(t.rgb-1.,0.)*(1.-t.a)*.14)*k;k*=.945;w+=g*.92;}o=vec4(a*.034*uRay,1.);}`;
  const PS = `#version 300 es
precision highp float;in vec2 U;out vec4 o;uniform sampler2D uC,uH;uniform vec2 uPx,uAt;uniform float uTime,uA,uAsp,uFlash,uSpot,uDim;${NOISE}
vec3 bl(float l){vec2 e=exp2(l)*uPx*.5;return(textureLod(uC,U+e,l).rgb+textureLod(uC,U-e,l).rgb+textureLod(uC,U+vec2(e.x,-e.y),l).rgb+textureLod(uC,U+vec2(-e.x,e.y),l).rgb)*.25;}
void main(){vec3 a=textureLod(uC,U,0.).rgb;vec2 d=(U-uAt)*vec2(uAsp,1.);float sp=exp(-dot(d,d)*16.)*uSpot;a*=1.+sp*1.5;
  vec3 r=vec3(0.);for(int x=0;x<4;x++)for(int y=0;y<4;y++)r+=textureLod(uH,U+(vec2(x,y)-1.5)*uPx*2.,0.).rgb;r/=16.;
  float f=fbm(vec2(U.x*uAsp*2.2-uTime*.035,U.y*2.6+uTime*.02));
  a+=r*(.55+.9*f);vec3 g=bl(3.)*.3+bl(5.)*.35+bl(6.7)*.35;a+=g*(.06+.2*f*f+uFlash*.4+sp*.35);
  vec2 q=U-.5;a*=(1.-dot(q,q)*.7)*uDim;a=clamp(a*(2.51*a+.03)/(a*(2.43*a+.59)+.14)*1.02,0.,1.);a=pow(a,vec3(1./2.2));a+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.03;o=vec4(a,uA);}`;
  const prog = (f) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const pF = prog(FS), pH = prog(HS), pP = prog(PS); if (!pF || !pH || !pP) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = (mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const put = (t, src) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const words = {}; let W = 0, H = 0, T = null;
  const use = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const frameOf = (v) => { // which part of the photograph fills the window: x, y, width, height
    const a = W / H, r = v.photo.ratio, c = v.clip || [0, 1], cw = v.inClip ? Math.max(.05, c[1] - c[0]) : 1, cx = v.inClip ? (c[0] + c[1]) / 2 : .5, [x0, y0, x1, y1] = v.box, at = v.at || [cx, .5];
    let w = Math.max((x1 - x0) / cw, (y1 - y0) * a / r); if (!v.loose) w = Math.min(w, 1 / cw, a / r); w /= v.zoom || 1; const h = w * r / a;
    let x = (x0 + x1) / 2 - w * at[0], y = (y0 + y1) / 2 - h * at[1];
    if (!v.loose) { const l = v.inClip ? c[0] : 0, m = v.inClip ? c[1] : 1; x = Math.min(1 - w * m, Math.max(-w * l, x)); y = Math.min(1 - h, Math.max(0, y)); }
    return [x, y, w, h];
  };
  return {
    size(w, h) { w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; if (T) { T.t.forEach((t) => gl.deleteTexture(t)); T.f.forEach((f) => gl.deleteFramebuffer(f)); }
      const t = [tex(1), tex(0)]; use(0, t[0]); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(W, H))) + 1, gl.RGBA16F, W, H); use(0, t[1]); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, Math.ceil(W / 2), Math.ceil(H / 2));
      const f = t.map((x) => { const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return b; }); T = { t, f }; },
    photo(img) { const t = tex(1); put(t, img); return t; },
    words(name, cv) { put(words[name] ||= tex(1), cv); },
    frameOf,
    draw(views, time, S) {
      if (gl.isContextLost()) return;
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(.012, .013, .018, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      for (const v of views) {
        const p = v.photo; if (!p.tex || v.alpha <= 0) continue; const V = frameOf(v), alpha = v.alpha ?? 1;
        const cut = (w, h, pad) => { if (!v.clip) return gl.disable(gl.SCISSOR_TEST); gl.enable(gl.SCISSOR_TEST); const a = Math.max(0, Math.round((v.clip[0] - pad) * w)), b = Math.min(w, Math.round((v.clip[1] + pad) * w)); gl.scissor(a, 0, Math.max(0, b - a), h); };
        gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, T.f[0]); gl.viewport(0, 0, W, H); cut(W, H, .06);
        gl.useProgram(pF.p); use(0, p.tex); use(1, words[p.text || 'slide']); gl.uniform1i(pF.u.uP, 0); gl.uniform1i(pF.u.uT, 1); gl.uniform4fv(pF.u.uV, V); gl.uniform2fv(pF.u.uM, S.move); gl.uniform1f(pF.u.uTime, time); gl.uniform1f(pF.u.uLit, S.lit); gl.uniform1f(pF.u.uHide, p.behind ? 1 : 0); gl.uniform1f(pF.u.uSoft, p.soft || 0); gl.uniform3fv(pF.u.uInk, p.ink || [1, 1, 1]);
        const q = p.screens || []; gl.uniform1i(pF.u.uN, q.length); if (q.length) { const o = new Float32Array(12), a = new Float32Array(12); q.forEach((s, i) => { o.set([s[0], s[1], S.on, 0], i * 4); a.set([s[2], s[3], s[4], s[5]], i * 4); }); gl.uniform4fv(pF.u.uO, o); gl.uniform4fv(pF.u.uA, a); }
        gl.drawArrays(gl.TRIANGLES, 0, 3); use(2, T.t[0]); gl.disable(gl.SCISSOR_TEST); gl.generateMipmap(gl.TEXTURE_2D);
        const s = p.glow || (q[0] || [.5, .3]), hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.f[1]); gl.viewport(0, 0, hw, hh); cut(hw, hh, .02); gl.useProgram(pH.p); gl.uniform1i(pH.u.uC, 2); gl.uniform2f(pH.u.uS, (s[0] - V[0]) / V[2], 1 - (s[1] - V[1]) / V[3]); gl.uniform1f(pH.u.uRay, 1 + S.lit); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); cut(W, H, 0); if (alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
        gl.useProgram(pP.p); use(3, T.t[1]); gl.uniform1i(pP.u.uC, 2); gl.uniform1i(pP.u.uH, 3); gl.uniform2f(pP.u.uPx, 1 / W, 1 / H); gl.uniform2f(pP.u.uAt, S.at[0], 1 - S.at[1]); gl.uniform1f(pP.u.uTime, time); gl.uniform1f(pP.u.uA, alpha); gl.uniform1f(pP.u.uAsp, W / H); gl.uniform1f(pP.u.uFlash, S.flash); gl.uniform1f(pP.u.uSpot, S.spot * (p.spot ?? 1)); gl.uniform1f(pP.u.uDim, S.dim * (p.dim ?? 1)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
  };
}
