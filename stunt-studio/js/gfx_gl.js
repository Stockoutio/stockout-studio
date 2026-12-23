// Stunt Studio, made by Stockout Studio
// gfx_gl.js: small helpers round WebGL2, and the pieces of shader code that several passes share.

export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
#define PI 3.14159265
#define TAU 6.2831853
#define sat(x) clamp(x, 0., 1.)
uniform int ONE;      // always 1: a loop whose end the compiler cannot know is not unrolled, and the start takes a third of the time
`;

export const TRI = `out vec2 vUV; void main() { vUV = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUV * 2. - 1., 0., 1.); }`;

/** compiles a program; uniforms are found by name and set through one function */
export function program(gl, vs, fs, name = '', defines = '') {
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([kind, src]) => {
    const s = gl.createShader(kind); gl.shaderSource(s, HEAD + defines + src); gl.compileShader(s); gl.attachShader(p, s); return s;
  });
  gl.linkProgram(p);
  const prog = { p, name, sh, u: null, units: 0 };
  const par = gl.getExtension('KHR_parallel_shader_compile');
  /** is the compiler through with it? (asks, does not wait) */
  prog.done = () => prog.u || !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR);
  /** waits for the compiler and collects the uniforms (called at the first use, so many programs can compile side by side) */
  prog.ready = () => {
    if (prog.u) return prog;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const why = sh.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p); throw new Error('shader ' + name + ': ' + why);
    }
    prog.u = {}; let unit = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); gl.useProgram(p);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i), nm = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(p, a.name), e = { loc, type: a.type, size: a.size, unit: -1 };
      if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE].includes(a.type)) { e.unit = unit++; gl.uniform1i(loc, e.unit); }
      prog.u[nm] = e;
    }
    if (prog.u.ONE) gl.uniform1i(prog.u.ONE.loc, 1);
    return prog;
  };
  return prog;
}

const TARGET = {};
/** use(gl, prog, {name: number | array | texture}): switches to the program and sets what is named; names the shader does not know are skipped */
export function use(gl, prog, vals) {
  prog.ready(); gl.useProgram(prog.p); if (vals) set(gl, prog, vals); return prog;
}
export function set(gl, prog, vals) {
  for (const k in vals) {
    const e = prog.u[k], v = vals[k]; if (!e || v === undefined || v === null) continue;
    switch (e.type) {
      case gl.FLOAT: v.length !== undefined ? gl.uniform1fv(e.loc, v) : gl.uniform1f(e.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
      case gl.INT: case gl.BOOL: v.length !== undefined ? gl.uniform1iv(e.loc, v) : gl.uniform1i(e.loc, v); break;
      case gl.INT_VEC2: gl.uniform2iv(e.loc, v); break;
      case gl.INT_VEC3: gl.uniform3iv(e.loc, v); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.loc, false, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
      default: gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(v.target, v.tex);
    }
  }
}

/** a texture; o: {w, h, d (3D), fmt: [internal, format, type], filter, mip, wrapS, wrapT, data} */
export function texture(gl, o) {
  const target = o.d ? gl.TEXTURE_3D : gl.TEXTURE_2D, tex = gl.createTexture(), [int, fmt, type] = o.fmt; gl.bindTexture(target, tex);
  const levels = o.mip ? Math.floor(Math.log2(Math.max(o.w, o.h))) + 1 : 1;
  if (o.d) gl.texStorage3D(target, levels, int, o.w, o.h, o.d); else gl.texStorage2D(target, levels, int, o.w, o.h);
  if (o.data) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); o.d ? gl.texSubImage3D(target, 0, 0, 0, 0, o.w, o.h, o.d, fmt, type, o.data) : gl.texSubImage2D(target, 0, 0, 0, o.w, o.h, fmt, type, o.data); }
  const f = o.filter === undefined ? gl.LINEAR : o.filter;
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : f);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, o.wrapS || gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, o.wrapT || gl.CLAMP_TO_EDGE); if (o.d) gl.texParameteri(target, gl.TEXTURE_WRAP_R, o.wrapR || gl.CLAMP_TO_EDGE);
  return { tex, target, w: o.w, h: o.h, d: o.d || 0, levels, fmt: o.fmt, free() { gl.deleteTexture(tex); } };
}

/** a framebuffer over textures (or layers of 3D textures: [texture, layer]) */
export function target(gl, colors, depth) {
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.tex, 0));
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0);
  if (colors.length > 1) gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  return { fb, w: (colors[0] || depth).w, h: (colors[0] || depth).h, free() { gl.deleteFramebuffer(fb); } };
}

// ---------------------------------------------------------------- shader code used in several places
export const NOISE = `
float hash1(uint n) { n = (n << 13U) ^ n; n = n * (n * n * 15731U + 789221U) + 1376312589U; return float(n & 0x7fffffffU) / float(0x7fffffff); }
vec3 hash3(uint n) { uvec3 k = n * uvec3(1597334673U, 3812015801U, 2798796415U); k = (k.x ^ k.y ^ k.z ^ (k.zxy >> 15U)) * uvec3(1597334673U, 3812015801U, 2798796415U); return vec3(k >> 8U) / 16777215.; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
uniform sampler2D uRnd;      // 256 x 256 points of chance, repeating
float vnoise(vec2 p) { vec2 i = floor(p), f = p - i; return textureLod(uRnd, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
vec2 rnd2(vec2 i) { return texelFetch(uRnd, ivec2(i) & 255, 0).gb; }
`;

// the panorama: the whole sky in one picture, finer round the sun and near the horizon
export const PANO = `
#define SKY_K .5
#define SKY_E0 -.0262
#define SKY_P .62
uniform float uSunAz;
vec2 skyUV(vec3 d) {
  float th = atan(d.y, d.x) - uSunAz; th -= TAU * floor(th / TAU + .5);
  return vec2((th + SKY_K * sin(th)) / TAU + .5, pow(sat((asin(clamp(d.z, -1., 1.)) - SKY_E0) / (PI * .5 - SKY_E0)), SKY_P));
}
vec2 skyAng(vec2 uv) {          // back: azimuth from the sun, height
  float x = (uv.x - .5) * TAU, th = x / (1. + SKY_K * .8 * exp(-x * x * .4)); for (int i = 0; i < 6; i++) th -= (th + SKY_K * sin(th) - x) / (1. + SKY_K * cos(th));
  return vec2(th, SKY_E0 + (PI * .5 - SKY_E0) * pow(uv.y, 1. / SKY_P));
}
vec3 skyDir(vec2 uv) { vec2 a = skyAng(uv); a.x += uSunAz; return vec3(cos(a.y) * cos(a.x), cos(a.y) * sin(a.x), sin(a.y)); }
`;
