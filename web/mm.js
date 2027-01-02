// mm.js - la page de Marée Mortelle. Le jeu lui-même est `surface.wasm` (compilé depuis le Blood) ;
// ce fichier lui fournit ce qu'un navigateur a de propre : les fichiers, le dessin des triangles de la scène
// (profondeur, sol texturé, eau, matériaux, arbres : porté de vendor/ui/mac/shaders.metal.inc) et la progression gardée.
import { start } from './vendor/host.js'

const etat = document.getElementById('etat')
const octets = async (chemin) => {
  const r = await fetch(chemin)
  if (!r.ok) throw Error(`${chemin} introuvable`)
  return new Uint8Array(await r.arrayBuffer())
}
const CLE = 'maree-mortelle.progression'

// ---------- triangles (WebGL2) : 64 octets par triangle : trois sommets, trois encres (demi-flottants), quatre mots `meta`
const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 a; layout(location=1) in vec2 b; layout(location=2) in vec2 c;
layout(location=3) in vec4 ia; layout(location=4) in vec4 ib; layout(location=5) in vec4 ic;
layout(location=6) in uvec4 meta;
uniform vec2 taille; uniform vec4 coupes[32];
out vec4 col; flat out uint genre; flat out vec4 tint; out vec2 pos; flat out vec4 coupe;
void main() {
  vec2 p = gl_VertexID == 0 ? a : gl_VertexID == 1 ? b : c;
  col = gl_VertexID == 0 ? ia : gl_VertexID == 1 ? ib : ic;
  genre = 1u;
  tint = vec4(1.0, 1.0, 1.0, 0.0);
  uint mode = meta.z & 255u, dq = meta.z >> 8u;
  float nz = 0.0;
  if (dq != 0u) {
    float off = col.a;
    if (mode == 0u) {
      int ob = int(meta.w << 16u) >> 16, oc = int(meta.w) >> 16;
      off = (gl_VertexID == 0 ? 0.0 : gl_VertexID == 1 ? float(ob) : float(oc)) / 256.0;
    }
    nz = clamp(0.5 - ((float(dq) / 16777215.0) * 600.0 - 300.0 + off) / 600.0, 0.0, 1.0);
  }
  uint tw = meta.w;
  if (mode == 2u) {
    genre = 3u;
    float dusk = float(tw >> 24u) / 255.0;
    tint = vec4(1.0 - 0.30 * dusk, 1.0 - 0.20 * dusk, 1.0 - 0.02 * dusk, float(tw & 0xFFFFFFu) / 4096.0);
  }
  if (mode == 3u) {
    genre = 4u;
    vec3 sq = vec3(float(tw & 255u), float((tw >> 8u) & 255u), float((tw >> 16u) & 255u)) / 255.0;
    tint = vec4(sq * sq, float(tw >> 24u));
  }
  if (mode == 1u) {
    genre = 2u;
    tint = vec4(float(tw & 255u), float((tw >> 8u) & 255u), float((tw >> 16u) & 255u), float(tw >> 24u) * (170.0 / 255.0)) / 170.0;
  }
  pos = p;
  // Découpe de la boîte qui contient le triangle (panneau défilant) : indice dans la table de la trame.
  coupe = meta.x < 32u ? coupes[meta.x] : vec4(-1.0e6, -1.0e6, 2.0e6, 2.0e6);
  gl_Position = vec4(p.x / taille.x * 2.0 - 1.0, 1.0 - p.y / taille.y * 2.0, nz * 2.0 - 1.0, 1.0);
}`
const FS = `#version 300 es
precision highp float; precision highp int;
#define saturate(x) clamp(x, 0.0, 1.0)
in vec4 col; flat in uint genre; flat in vec4 tint; in vec2 pos; flat in vec4 coupe;
uniform sampler2D sol; uniform sampler2D arbres;
out vec4 o;
float bm_h21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float bm_vn(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(bm_h21(i), bm_h21(i + vec2(1.0, 0.0)), f.x), mix(bm_h21(i + vec2(0.0, 1.0)), bm_h21(i + vec2(1.0, 1.0)), f.x), f.y);
}

vec4 bm_water(vec2 P, float d, float t, vec3 tint) {
    float n = bm_vn(P * 0.42 + t * vec2(0.22, 0.10)) * bm_vn(P * 0.95 + t * vec2(-0.17, 0.26));
    float m = bm_vn(P * 2.3 + t * vec2(0.31, -0.2)) * bm_vn(P * 3.7 + t * vec2(-0.27, 0.33));
    float fine = bm_vn(P * 9.0 + t * vec2(0.5, 0.35)) * bm_vn(P * 13.0 - t * vec2(0.45, 0.4));
    float edge = min(min(P.x, P.y), min(56.0 - P.x, 56.0 - P.y));
    float ke = smoothstep(0.0, 5.0, edge);
    float dd = mix(6.0, d + 0.06 * (m - 0.25), ke);
    if (dd <= 0.0) { return vec4(0.0, 0.0, 0.0, 0.0); }
    vec3 deep = vec3(0.0103, 0.0685, 0.1329);
    vec3 mid = vec3(0.030, 0.220, 0.290);
    vec3 shal = vec3(0.1746, 0.5395, 0.4564);
    float kd = smoothstep(0.0, 2.6, dd);
    vec3 c = mix(shal, mid, smoothstep(0.0, 0.9, dd));
    c = mix(c, deep, smoothstep(0.5, 2.6, dd));
    c *= 0.86 + 0.5 * n + 0.22 * (m - 0.25);
    float cw = bm_vn(P * 1.6 + vec2(m, n) * 1.5 + t * 0.12);
    float caus = pow(1.0 - abs(cw * 2.0 - 1.0), 6.0) * (1.0 - smoothstep(0.3, 1.8, dd));
    c += vec3(0.10, 0.16, 0.13) * caus;
    vec2 Pa = vec2(P.x + P.y, (P.x - P.y) * 3.4);
    float swell = bm_vn(Pa * 0.33 + t * vec2(0.10, 0.05)) + 0.5 * bm_vn(Pa * 0.9 - t * vec2(0.16, 0.07));
    c *= 0.84 + 0.2 * swell;
    float w1 = bm_vn(Pa * 2.1 + t * vec2(0.45, 0.12));
    float w2 = bm_vn(Pa * 3.7 - t * vec2(0.30, 0.22));
    c *= 0.93 + 0.28 * (w1 * w2);
    float a = min(0.97, 0.30 + dd * 0.42) * smoothstep(0.0, 0.14, dd);
    float fn = bm_vn(P * 4.1 + t * vec2(0.4, -0.3)) * 0.6 + fine * 1.6;
    float along = bm_vn(P * 0.55 + 11.0);
    float sw = 0.5 + 0.5 * sin(t * 1.1 + along * 9.0);
    float reach = 0.10 + 0.34 * sw * sw;
    float shore = max(0.0, 1.0 - dd / reach) * smoothstep(0.0, 0.02, dd) * (0.45 + 0.9 * fn) * (0.55 + 0.6 * sw);
    float lace = smoothstep(0.55, 0.8, bm_vn(P * 6.0 + t * vec2(0.15, -0.1)) + 0.25 * fine) * (1.0 - smoothstep(reach, reach * 2.2, dd)) * (1.0 - sw) * 0.5;
    shore = saturate(shore + lace);
    float ph = dd * 9.0 + t * 0.9 + n * 5.0;
    float lines = smoothstep(0.80, 0.98, sin(ph)) * (1.0 - smoothstep(0.15, 1.1, dd)) * smoothstep(0.25, 0.7, fn);
    float foam = saturate(shore + 0.55 * lines);
    c = mix(c, vec3(0.86, 0.93, 0.93), foam * 0.85);
    a = max(a, foam * 0.6);
    a = mix(a, 1.0, max(1.0 - ke, smoothstep(2.2, 3.4, dd)));
    c *= tint;
    return vec4(c * a, a);
}

vec3 bm_mat(vec2 uv, vec2 fw, vec3 base, uint m) {
    float f = max(max(fw.x, fw.y), 1e-5);
    float k = 1.0;
    vec3 hue = vec3(1.0, 1.0, 1.0);
    float cell = 0.2;
    if (m == 1u) {
        cell = 0.17;
        float row = uv.y / 0.21;
        float r = floor(row);
        float fr = row - r;
        float col = uv.x / 0.17 + 0.5 * mod(abs(r), 2.0);
        float ci = floor(col);
        float fc = col - ci;
        float h = bm_h21(vec2(ci, r));
        float lip = smoothstep(0.0, 0.22, fr);
        float gap = smoothstep(0.0, 0.12, fc) * smoothstep(1.0, 0.88, fc);
        k = (0.80 + 0.40 * h) * (0.55 + 0.45 * lip) * (0.78 + 0.22 * gap) * (0.92 + 0.18 * fr) * 1.08;
        hue = vec3(1.0, 0.92 + 0.16 * bm_h21(vec2(r, ci)), 0.9 + 0.2 * h);
    } else if (m == 2u) {
        cell = 0.15;
        float row = uv.y / 0.17;
        float r = floor(row);
        float fr = row - r;
        float col = uv.x / 0.15 + 0.5 * mod(abs(r), 2.0);
        float ci = floor(col);
        float fc = col - ci;
        float h = bm_h21(vec2(ci, r));
        k = (0.82 + 0.36 * h) * (0.6 + 0.4 * smoothstep(0.0, 0.2, fr)) * (0.82 + 0.18 * smoothstep(0.0, 0.1, fc)) * 1.08;
        hue = vec3(0.95 + 0.1 * h, 1.0, 1.0 + 0.1 * bm_h21(vec2(r, ci)));
    } else if (m == 3u) {
        cell = 0.12;
        float n1 = bm_vn(uv * 2.6);
        float n2 = bm_vn(uv * 9.0 + 7.0);
        float n3 = bm_vn(uv * 31.0);
        k = (0.86 + 0.16 * n1 + 0.10 * n2 + 0.08 * n3) * (0.80 + 0.20 * smoothstep(0.0, 0.7, uv.y));
    } else if (m == 4u) {
        cell = 0.3;
        float row = uv.y / 0.34;
        float r = floor(row);
        float fr = row - r;
        float col = uv.x / 0.58 + 0.5 * mod(abs(r), 2.0) + 0.3 * bm_h21(vec2(r, 3.0));
        float ci = floor(col);
        float fc = col - ci;
        float h = bm_h21(vec2(ci, r));
        float mortar = smoothstep(0.0, 0.09, fr) * smoothstep(1.0, 0.91, fr) * smoothstep(0.0, 0.05, fc) * smoothstep(1.0, 0.95, fc);
        float grain = bm_vn(uv * 14.0) * 0.5 + bm_vn(uv * 37.0) * 0.5;
        k = (0.84 + 0.26 * h) * (0.66 + 0.34 * mortar) * (0.9 + 0.2 * grain) * 1.04;
        hue = vec3(1.0 + 0.06 * (h - 0.5), 1.0, 1.0 - 0.08 * (h - 0.5));
    } else if (m == 8u) {
        cell = 0.3;
        float n1 = bm_vn(uv * 3.0);
        float row = uv.y / 0.26 + 0.5 * bm_vn(vec2(uv.x * 3.5, 7.0));
        float fr = row - floor(row);
        float streak = bm_vn(vec2(uv.x * 26.0, uv.y * 6.0 + floor(row) * 3.1));
        float tuft = bm_vn(uv * 11.0 + 5.0);
        k = (0.55 + 0.62 * fr) * (0.74 + 0.5 * streak) * (0.8 + 0.4 * n1) * (0.85 + 0.3 * tuft) * 1.08;
        hue = vec3(0.85 + 0.45 * streak * fr, 1.0, 0.75 + 0.3 * tuft);
    } else if (m == 9u) {
        cell = 0.5;
        float n1 = bm_vn(uv * 1.3);
        float n2 = bm_vn(uv * 3.7 + 4.0);
        float n3 = bm_vn(uv * 11.0);
        float n4 = bm_vn(uv * 31.0);
        float pit = smoothstep(0.6, 0.85, bm_vn(uv * 17.0 + 2.0));
        float lichen = smoothstep(0.55, 0.75, bm_vn(uv * 2.6 + 20.0) + 0.2 * n3);
        k = (0.5 + 0.55 * n1 + 0.4 * n2 + 0.2 * n3 + 0.12 * n4) * (1.0 - 0.22 * pit) * 0.92;
        hue = mix(vec3(1.05, 1.0, 0.93), vec3(0.8, 1.0, 0.62), lichen * 0.55);
    } else if (m == 6u) {
        cell = 0.13;
        float row = uv.y / 0.17;
        float r = floor(row);
        float fr = row - r;
        float col = uv.x / 1.7 + bm_h21(vec2(r, 7.0));
        float ci = floor(col);
        float fc = col - ci;
        float h = bm_h21(vec2(ci, r));
        float h2 = bm_h21(vec2(r, ci + 3.0));
        float joint = smoothstep(0.0, 0.10, fr) * smoothstep(1.0, 0.92, fr) * smoothstep(0.0, 0.015, fc);
        float gr = bm_vn(vec2(uv.x * 3.0 + h * 9.0, uv.y * 46.0));
        k = (0.74 + 0.46 * h) * (0.55 + 0.45 * joint) * (0.88 + 0.24 * gr) * 1.1;
        hue = vec3(1.0, 0.93 + 0.12 * h2, 0.82 + 0.3 * h2);
    } else if (m == 7u) {
        cell = 0.1;
        float fs = fract(uv.x / 0.55);
        float seam = smoothstep(0.0, 0.05, fs) * smoothstep(1.0, 0.95, fs);
        k = (0.86 + 0.14 * bm_vn(uv * 1.7) + 0.08 * bm_vn(uv * 9.0) + 0.05 * bm_vn(uv * vec2(60.0, 60.0))) * (0.84 + 0.16 * seam);
        hue = vec3(1.0, 1.0 - 0.05 * bm_vn(uv * 0.9 + 4.0), 1.0 - 0.14 * bm_vn(uv * 0.9 + 4.0));
    } else {
        cell = 0.1;
        float gr = 0.5 * bm_vn(uv * vec2(4.0, 34.0)) + 0.5 * bm_vn(uv * vec2(34.0, 4.0));
        k = 0.82 + 0.36 * gr;
    }
    float lod = saturate((cell / f - 1.5) / 3.0);
    return base * mix(vec3(1.0, 1.0, 1.0), k * hue, lod);
}


// Le calcul se fait en lumière linéaire, prémultipliée ; l'écran attend du sRGB.
vec4 ecran(vec4 pm) {
  float al = clamp(pm.a, 0.0, 1.0);
  vec3 lin = al > 0.0001 ? pm.rgb / al : vec3(0.0);
  vec3 s = mix(lin * 12.92, 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lin));
  return vec4(clamp(s, 0.0, 1.0) * al, al);
}
void main() {
  if (pos.x < coupe.x || pos.y < coupe.y || pos.x > coupe.x + coupe.z || pos.y > coupe.y + coupe.w) discard;
  vec2 fwuv = fwidth(col.xy);
  if (genre == 4u && tint.a > 14.5) {
    vec4 tc = texture(arbres, col.xy);
    float ta = saturate((tc.a - 0.3) / 0.4);
    if (ta <= 0.02) discard;
    o = ecran(vec4(tc.rgb * tint.rgb * ta, ta));
  } else if (genre == 4u) {
    o = ecran(vec4(bm_mat(col.xy, fwuv, tint.rgb, uint(tint.a + 0.5)), 1.0));
  } else if (genre == 3u) {
    vec4 w = bm_water(col.xy * 56.0, col.z, tint.a, tint.rgb);
    if (w.a <= 0.0005) discard;
    o = ecran(w);
  } else if (genre == 2u) {
    vec3 tc = texture(sol, col.xy).rgb;
    float kw = tint.a * saturate((tc.g - max(tc.r, tc.b)) * 9.0);
    float grey = (tc.r + tc.g + tc.b) * 0.36;
    tc = mix(tc, vec3(grey), 0.7 * kw) * (1.0 - 0.22 * kw);
    o = ecran(vec4(tc * col.z * tint.rgb, 1.0));
  } else {
    if (col.a <= 0.0005) discard;
    o = ecran(col);
  }
}`

function peintre(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, preserveDrawingBuffer: true })
  if (!gl) throw Error('WebGL2 indisponible')
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(prog, sh)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog))
  gl.useProgram(prog)
  const taille = gl.getUniformLocation(prog, 'taille')
  const coupes = gl.getUniformLocation(prog, 'coupes')
  const table = new Float32Array(128)
  gl.uniform1i(gl.getUniformLocation(prog, 'sol'), 0)
  gl.uniform1i(gl.getUniformLocation(prog, 'arbres'), 1)
  const tampon = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon)
  for (let i = 0; i < 7; i++) {
    gl.enableVertexAttribArray(i)
    if (i < 3) gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 64, i * 8)
    else if (i < 6) gl.vertexAttribPointer(i, 4, gl.HALF_FLOAT, false, 64, 24 + (i - 3) * 8)
    else gl.vertexAttribIPointer(i, 4, gl.UNSIGNED_INT, 64, 48)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  const textures = [null, null]
  // Pose une image (sRGB, non prémultipliée, première ligne en haut) dans l'unité 0 (sol) ou 1 (arbres).
  const texture = (unite, image) => {
    gl.activeTexture(gl.TEXTURE0 + unite)
    if (textures[unite]) gl.deleteTexture(textures[unite])
    const t = textures[unite] = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  // Dessine `n` triangles pris dans `vue` (octets).
  const peindre = (vue, n, largeur, hauteur, echelle, clips, nclips) => {
    const w = Math.round(largeur * echelle), h = Math.round(hauteur * echelle)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clearDepth(1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (n === 0) return
    gl.uniform2f(taille, largeur, hauteur)
    // Table des découpes de la trame : 32 octets par entrée, le rectangle en tête (x, y, largeur, hauteur).
    const nc = Math.min(nclips || 0, 32)
    const lu = nc ? new DataView(clips.buffer, clips.byteOffset, clips.byteLength) : null
    for (let i = 0; i < 32; i++) {
      const ok = i < nc && (i + 1) * 32 <= clips.byteLength
      for (let k = 0; k < 4; k++) table[i * 4 + k] = ok ? lu.getFloat32(i * 32 + k * 4, true) : (k < 2 ? -1e6 : 2e6)
    }
    gl.uniform4fv(coupes, table)
    gl.bufferData(gl.ARRAY_BUFFER, vue, gl.DYNAMIC_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, n)
  }
  return { peindre, texture, max: gl.getParameter(gl.MAX_TEXTURE_SIZE) }
}

const image = async (chemin) => createImageBitmap(await (await fetch(chemin)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })

// ---------- son (Web Audio) : le jeu écrit des commandes texte MCI, les mêmes que sous Windows
// (`open "fichier" type mpegvideo alias nom`, `play nom [from 0] [repeat]`, `stop nom`, `setaudio nom volume to 0..1000`).
const son = { ctx: null, alias: new Map(), tampons: new Map() }

function ouvrirSon() {
  if (!son.ctx) son.ctx = new AudioContext()
  if (son.ctx.state === 'suspended') son.ctx.resume()
}

// Un fichier décodé, gardé tant qu'on ne l'oublie pas. Les sons sont servis compressés (.m4a).
function tampon(url) {
  let t = son.tampons.get(url)
  if (!t) {
    t = octets(url).then((o) => son.ctx.decodeAudioData(o.buffer))
    t.catch(() => son.tampons.delete(url))
    son.tampons.set(url, t)
  }
  return t
}

function taire(a) {
  a.jeton++
  if (a.source) { try { a.source.stop() } catch {} a.source.disconnect(); a.source = null }
}

function commande(ligne) {
  if (!son.ctx) son.ctx = new AudioContext()
  let m
  if ((m = ligne.match(/^open "(.*)" type \S+ alias (\S+)$/))) {
    const url = m[1].replace(/^(\.\.\/)+/, '').replace(/\.wav$/, '.m4a')
    const gain = son.ctx.createGain()
    gain.connect(son.ctx.destination)
    // Les bruitages sont courts : on les décode d'avance. Les airs (une minute et demie chacun) attendent d'être joués.
    const court = /\/son_/.test(url)
    if (court) tampon(url).catch(() => {})
    son.alias.set(m[2], { url, gain, source: null, jeton: 0, court })
  } else if ((m = ligne.match(/^play (\S+)( from \d+)?( repeat)?$/))) {
    const a = son.alias.get(m[1])
    if (!a) return
    const boucle = !!m[3]
    // Avant le premier geste le navigateur retient le son : un bruitage retenu partirait en retard, on le laisse tomber.
    if (!boucle && son.ctx.state !== 'running') return
    taire(a)
    const jeton = a.jeton
    tampon(a.url).then((t) => {
      if (a.jeton !== jeton) return
      const s = a.source = son.ctx.createBufferSource()
      s.buffer = t
      s.loop = boucle
      s.connect(a.gain)
      s.start()
    }).catch((err) => console.warn(a.url, err))
  } else if ((m = ligne.match(/^stop (\S+)$/))) {
    const a = son.alias.get(m[1])
    if (!a) return
    taire(a)
    if (!a.court) son.tampons.delete(a.url) // un air arrêté rend sa mémoire
  } else if ((m = ligne.match(/^setaudio (\S+) volume to (\d+)$/))) {
    const a = son.alias.get(m[1])
    if (a) a.gain.gain.value = Math.min(Number(m[2]), 1000) / 1000
  }
}

const TAILLE_SONS = 16384
let tamponSons = 0
function sons() {
  if (!tamponSons) tamponSons = jeu.blood_alloc(TAILLE_SONS, 16) >>> 0
  if (!tamponSons) return
  for (;;) {
    const n = jeu.mm_sons(poignee, tamponSons, TAILLE_SONS)
    if (!n) break
    const texte = new TextDecoder().decode(new Uint8Array(jeu.memory.buffer, tamponSons, n))
    for (const ligne of texte.split('\n')) if (ligne) commande(ligne)
  }
}

// ---------- liaison avec le jeu
let jeu = null, poignee = 0n, scene = null, dessus = null, taille = '', decorVu = -1, progresVu = -1n
const fichiers = { meshes: [], cartes: [], arbres: null }
const stats = { images: 0, triangles: 0, son }
globalThis.__mm_stats = stats

function copier(e, source) {
  const n = Math.max(source.length, 1)
  const p = e.blood_alloc(n, 16) >>> 0
  if (!p) throw Error('mémoire insuffisante')
  new Uint8Array(e.memory.buffer, p, source.length).set(source)
  return [p, source.length, n]
}
function donner(e, fonction, h, source) {
  const [p, n, cap] = copier(e, source)
  const ok = fonction(h, p, n)
  e.blood_free(p, cap)
  return ok
}

async function poserSol(n) {
  try { scene.texture(0, await image(`assets/sol${n}.jpg`)) } catch (err) { console.warn(`sol${n}.jpg`, err) }
}

globalThis.__mm = {
  // Appelé par l'hôte dès que le jeu est ouvert : on lui donne les maillages, les cartes et la progression gardée.
  ouvert(e, h) {
    jeu = e
    poignee = h
    for (const m of fichiers.meshes) donner(e, e.mm_mesh, h, m)
    for (const c of fichiers.cartes) donner(e, e.mm_carte, h, c)
    // Progression gardée : « n<terrains>,<missions> » (masques de bits), ou l'ancien nombre de terrains ouverts.
    const garde = localStorage.getItem(CLE) ?? '1'
    let ouverts = 1, missions = 0
    if (garde.startsWith('n') || garde.startsWith('m')) {
      const [t, m] = garde.slice(1).split(',').map(Number)
      ouverts = (t || 1) >>> 0
      missions = (m || 0) >>> 0
      // « m » : trente missions, avant l'insertion des deux missions à palissade aux rangs 11 et 22 (voir done_new).
      if (garde.startsWith('m')) {
        let r = 0
        for (let j = 0; j < 30; j++) if ((missions >>> j) & 1) r |= 1 << (j + (j >= 11 ? 1 : 0) + (j >= 21 ? 1 : 0))
        missions = r >>> 0
      }
    } else {
      ouverts = ((1 << Math.min(Math.max(Number(garde) || 1, 1), 9)) - 1) >>> 0
    }
    const sols = (1 << fichiers.cartes.length) - 1
    const ok = e.mm_pret(h, sols, fichiers.arbres ? 1 : 0, ouverts, missions, innerWidth, innerHeight)
    taille = `${innerWidth}x${innerHeight}`
    if (!ok) throw Error('carte illisible')
  },
  // Appelé après chaque image : triangles, texture du sol, progression.
  trame(frame, largeur, hauteur, echelle) {
    if (!jeu) return
    if (taille !== `${largeur}x${hauteur}`) {
      taille = `${largeur}x${hauteur}`
      jeu.mm_taille(poignee, largeur, hauteur)
    }
    const e = jeu.mm_etat(poignee)
    const decor = Number(e & 255n), progres = jeu.mm_progres(poignee)
    const total = frame.triCount, fond = Math.min(Number(e >> 32n), total)
    if (decor !== decorVu) { decorVu = decor; poserSol(decor) }
    if (progres !== progresVu) { progresVu = progres; localStorage.setItem(CLE, `n${progres & 0xffffffffn},${progres >> 32n}`) }
    // La scène est le premier lot de triangles : la page la peint sous l'interface, les vignettes dessus.
    const vue = frame.tris
    scene.peindre(vue.subarray(0, fond * 64), fond, largeur, hauteur, echelle, frame.clips, frame.clipCount)
    dessus.peindre(vue.subarray(fond * 64, total * 64), total - fond, largeur, hauteur, echelle, frame.clips, frame.clipCount)
    sons()
    stats.images++
    stats.triangles = total
  },
}

try {
  const wasm = await WebAssembly.instantiate(await octets('surface.wasm'), {})
  const x = wasm.instance.exports
  // Le jeu dit lui-même quels maillages et combien de décors il attend.
  const noms = []
  const p = x.blood_alloc(64, 16) >>> 0
  for (let i = 0; ; i++) {
    const n = x.mm_nom(i, p, 64)
    if (!n) break
    noms.push(new TextDecoder().decode(new Uint8Array(x.memory.buffer, p, n)))
  }
  x.blood_free(p, 64)
  const decors = x.mm_decors()
  // Un maillage absent est donné vide, comme le fait la version native.
  fichiers.meshes = await Promise.all(noms.map((n) => octets(`assets/${n}.bsm`).catch(() => new Uint8Array(0))))
  fichiers.cartes = await Promise.all(Array.from({ length: decors }, (_, s) => octets(`assets/carte${s || ''}.bin`)))
  scene = peintre(document.getElementById('scene'))
  dessus = peintre(document.getElementById('dessus'))
  try {
    fichiers.arbres = await image('assets/arbres.png')
    scene.texture(1, fichiers.arbres)
    dessus.texture(1, fichiers.arbres)
  } catch (err) { console.warn('arbres.png', err) }
  // Le sol du premier décor est posé avant la première image : rien ne la redessine tant que la souris n'a pas bougé.
  await poserSol(0)
  decorVu = 0

  // Un navigateur ne joue du son qu'après un geste : on ouvre le son au premier clic ou à la première touche.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, ouvrirSon, { capture: true })

  // Pincement à deux doigts : la page ne zoome jamais (les boutons gardent leur taille), seule la carte zoome.
  const doigts = new Map()
  let ecart = 0
  const mesure = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (doigts.size === 2) { ecart = mesure(); }
  }, { capture: true })
  addEventListener('pointermove', (e) => {
    if (!doigts.has(e.pointerId)) return
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (doigts.size !== 2 || !jeu) return
    const d = mesure()
    if (ecart > 10 && d > 10) jeu.mm_pince(poignee, -Math.log(d / ecart) / 0.004)
    ecart = d
    e.stopPropagation() // à deux doigts, la carte ne glisse pas
  }, { capture: true })
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { doigts.delete(e.pointerId); ecart = 0 }, { capture: true })
  // Safari : gestes de zoom de la page et double appui.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(type, (e) => e.preventDefault(), { passive: false })
  addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
  addEventListener('dblclick', (e) => e.preventDefault(), { passive: false })
  // Pavé tactile d'un ordinateur : le pincement arrive comme une molette avec Ctrl, qui zoomerait la page.
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return
    e.preventDefault()
    e.stopPropagation()
    if (jeu) jeu.mm_pince(poignee, e.deltaY * 25)
  }, { capture: true, passive: false })
  await start()
  etat.remove()
} catch (err) {
  etat.textContent = `Le jeu n'a pas pu démarrer : ${err.message ?? err}`
  throw err
}
