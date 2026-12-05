/* lobo / reaper — GLSL sources.
 *
 * Three passes:
 *   SCENE     ray-marches the wolf and the backdrop into a small buffer (2x3 samples per glyph cell)
 *   SELECT    for every cell picks the glyph whose shape is closest to the 6 samples
 *   COMPOSITE draws the glyphs at native resolution and adds the glow
 *
 * Scene buffer channels (sqrt-encoded): R = white light, G = accent light, B = glow.
 */
'use strict';

window.LOBO_SHADERS = (() => {

const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

/* ------------------------------------------------------------------ scene */

const SCENE = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

out vec4 fragColor;

uniform vec2  uRes;      // scene buffer size
uniform float uAspect;   // width / height of the glyph grid on screen
uniform float uZoom;     // 1 on wide screens, more on narrow ones so the sickles stay in the frame
uniform float uTime;
uniform int   uFrame;
uniform mat3  uHead;     // head space -> world rotation
uniform vec4  uAnim;     // blink 0..1, jaw angle, ear twitch L, ear twitch R
uniform vec4  uAudio;    // bass, mid, high, level
uniform vec4  uOptA;     // hood, sickles, halo (0 off, 1 eclipse, 2 moon), forest
uniform vec4  uOptB;     // weather (0 off, 1 snow, 2 embers, 3 rain), amount, fog, breath
uniform vec2  uPar;      // parallax -1..1
uniform vec4  uCam;      // yaw, pitch, distance, unused
uniform sampler2D uSpec; // 64x1 spectrum

#define ZERO (min(uFrame, 0))
const float PI = 3.14159265;

// ---------------------------------------------------------------- helpers

float hash11(float p){ p = fract(p*0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
vec2  hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz)*p3.zy); }
float hash31(vec3 p3){ p3 = fract(p3*0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y)*p3.z); }

float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0 - 2.0*f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float vnoise3(vec3 p){
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.0 - 2.0*f);
    float a = mix(mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
                  mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
    float b = mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
                  mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y);
    return mix(a, b, f.z);
}
float fbm(vec2 p){
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; }
    return s;
}

// coordinates of v in a frame rotated counter-clockwise by a
vec2 rotTo(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x*c + v.y*s, -v.x*s + v.y*c); }

float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0)/k; return min(a, b) - h*h*k*0.25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
vec2  opU(vec2 a, vec2 b){ return a.x < b.x ? a : b; }

float sdEllipsoid(vec3 p, vec3 r){ float k0 = length(p/r); float k1 = length(p/(r*r)); return k0*(k0 - 1.0)/k1; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba)/dot(ba, ba), 0.0, 1.0);
    return length(pa - ba*h) - r;
}
float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2){
    vec3 ba = b - a;
    float l2 = dot(ba, ba);
    float rr = r1 - r2;
    float a2 = l2 - rr*rr;
    float il2 = 1.0/l2;
    vec3 pa = p - a;
    float y = dot(pa, ba);
    float z = y - l2;
    vec3 xv = pa*l2 - ba*y;
    float x2 = dot(xv, xv);
    float y2 = y*y*l2;
    float z2 = z*z*l2;
    float k = sign(rr)*rr*rr*x2;
    if (sign(z)*a2*z2 > k) return sqrt(x2 + z2)*il2 - r2;
    if (sign(y)*a2*y2 < k) return sqrt(x2 + y2)*il2 - r1;
    return (sqrt(x2*a2*il2) + y*rr)*il2 - r1;
}

// ------------------------------------------------------------------- wolf

const vec3 NECK     = vec3(0.0, -0.42, -0.22);  // head pivot, world
const vec3 HEAD_OFF = vec3(0.0,  0.60,  0.16);  // skull origin relative to the pivot, head space
const vec2 EYE_C    = vec2(0.275, 0.115);

vec3 toHead(vec3 p){ return (p - NECK)*uHead - HEAD_OFF; }

vec3 earFrame(vec3 q, float tw){
    vec3 e = q - vec3(0.38, 0.47, -0.27);
    e.xy = rotTo(e.xy, -0.36 - tw);
    e.yz = rotTo(e.yz, -0.12);
    return e;
}
float earInnerD(vec3 e){
    float zc = e.z - 0.9*e.x*e.x;
    return sdRoundCone(vec3(e.x, e.y - 0.05, zc - 0.11), vec3(0.0), vec3(0.03, 0.60, 0.0), 0.165, 0.015);
}
float sdEar(vec3 e){
    float zc = e.z - 0.9*e.x*e.x;
    float cone = sdRoundCone(vec3(e.x, e.y, zc), vec3(0.0), vec3(0.04, 0.80, 0.0), 0.27, 0.03);
    float ear = smax(cone, abs(zc) - 0.09, 0.06);
    return smax(ear, -earInnerD(e), 0.035);
}

float sdHood(vec3 p){
    vec3 q = vec3(abs(p.x), p.y, p.z);
    float o = sdEllipsoid(q - vec3(0.0, 0.16, -0.22), vec3(0.86, 0.90, 1.00));
    vec3 e = earFrame(q, 0.0);
    o = smin(o, sdRoundCone(e, vec3(0.0, -0.05, 0.0), vec3(0.04, 0.90, 0.0), 0.34, 0.07), 0.18);
    o = smin(o, sdRoundCone(q, vec3(0.0, -0.30, -0.30), vec3(0.0, -1.20, -0.36), 0.80, 1.00), 0.20);
    float shell = abs(o) - 0.035;
    float cut = sdEllipsoid(q - vec3(0.0, -0.12, 0.85), vec3(0.60, 0.76, 0.85));
    return smax(shell, -cut, 0.06);
}

// head: fur distance, plus the nearest of nose / teeth as (distance, material)
void sdHead(vec3 p, out float fur, out vec2 parts){
    vec3 q = vec3(abs(p.x), p.y, p.z);
    float tw = p.x < 0.0 ? uAnim.w : uAnim.z;

    float d = sdEllipsoid(q - vec3(0.0, 0.12, -0.14), vec3(0.58, 0.53, 0.74));            // skull
    vec3 b = q - vec3(0.20, 0.275, 0.40);                                                 // brow ridge
    b.xy = rotTo(b.xy, 0.46);
    d = smin(d, sdEllipsoid(b, vec3(0.22, 0.09, 0.22)), 0.10);
    d = smax(d, -sdCapsule(p, vec3(0.0, 0.20, 0.66), vec3(0.0, 0.50, 0.42), 0.035), 0.07); // furrow between the brows
    d = smin(d, sdEllipsoid(q - vec3(0.39, -0.12, 0.10), vec3(0.26, 0.25, 0.42)), 0.16);   // cheekbone
    d = smin(d, sdRoundCone(q, vec3(0.0, -0.12, 0.40), vec3(0.0, -0.27, 1.32), 0.295, 0.160), 0.16); // muzzle
    d = smin(d, sdEllipsoid(q - vec3(0.115, -0.365, 1.12), vec3(0.13, 0.12, 0.29)), 0.07); // flews
    d = smax(d, -(length(q - vec3(EYE_C, 0.70)) - 0.150), 0.07);                           // eye socket

    if (uOptA.x < 0.5) {
        d = smin(d, sdEar(earFrame(q, tw)), 0.10);
        float t = sdRoundCone(q, vec3(0.50,  0.00, -0.08), vec3(1.00,  0.12, -0.40), 0.24, 0.02);   // cheek ruff
        t = min(t, sdRoundCone(q, vec3(0.52, -0.20, -0.02), vec3(1.10, -0.42, -0.30), 0.27, 0.02));
        t = min(t, sdRoundCone(q, vec3(0.44, -0.42,  0.00), vec3(0.84, -0.88, -0.22), 0.26, 0.02));
        t = min(t, sdRoundCone(q, vec3(0.26, -0.55,  0.02), vec3(0.44, -1.06, -0.12), 0.22, 0.02));
        t = min(t, sdRoundCone(q, vec3(0.55, -0.10, -0.20), vec3(0.92, -0.16, -0.52), 0.18, 0.02));
        t = min(t, sdRoundCone(q, vec3(0.50, -0.32, -0.10), vec3(0.92, -0.64, -0.40), 0.20, 0.02));
        d = smin(d, t, 0.11);
    }

    vec3 j = q - vec3(0.0, -0.36, 0.18);                                                   // jaw
    j.yz = rotTo(j.yz, uAnim.y);
    float jaw = sdRoundCone(j, vec3(0.0, -0.10, 0.05), vec3(0.0, -0.135, 1.00), 0.19, 0.095);
    d = smin(d, jaw, 0.035);
    fur = d;

    parts = vec2(sdEllipsoid(q - vec3(0.0, -0.215, 1.455), vec3(0.108, 0.084, 0.088)), 2.0);   // nose
    float th = sdRoundCone(q, vec3(0.132, -0.42, 1.14), vec3(0.124, -0.60, 1.17), 0.034, 0.004);
    th = min(th, sdRoundCone(j, vec3(0.085, -0.02, 0.88), vec3(0.085, 0.10, 0.90), 0.028, 0.004));
    parts = opU(parts, vec2(th, 3.0));
}

void sdBody(vec3 p, out float fur, out float cloak){
    float br = sin(uTime*1.15)*0.012*uOptB.w;
    vec3 q = vec3(abs(p.x), p.y, p.z);

    float n = sdRoundCone(q, vec3(0.0, -0.25, -0.30), vec3(0.0, -1.45, -0.50), 0.46, 0.70);
    n = smin(n, sdEllipsoid(q - vec3(0.0, -0.86, 0.02), vec3(0.56, 0.46, 0.40)), 0.15);      // chest ruff
    float t = sdRoundCone(q, vec3(0.00, -0.95, 0.26), vec3(0.00, -1.36, 0.40), 0.20, 0.02);
    t = min(t, sdRoundCone(q, vec3(0.22, -0.90, 0.20), vec3(0.30, -1.30, 0.34), 0.19, 0.02));
    t = min(t, sdRoundCone(q, vec3(0.42, -0.82, 0.08), vec3(0.60, -1.20, 0.20), 0.18, 0.02));
    t = min(t, sdRoundCone(q, vec3(0.12, -0.72, 0.30), vec3(0.14, -1.08, 0.46), 0.17, 0.02));
    fur = smin(n, t, 0.12);

    vec3 c = q - vec3(0.0, -2.42 + br, -0.55);
    float cl = sdEllipsoid(c, vec3(2.10, 1.45, 1.05));
    float ang = atan(q.x, -(p.y + 0.9));
    float folds = sin(ang*14.0 + sin(p.y*3.0)*1.5)*0.035 + sin(ang*31.0)*0.012;
    cl += folds*smoothstep(-0.9, -1.6, p.y);

    vec3 k = p - vec3(0.0, -1.02 + br, -0.28);
    k.yz = rotTo(k.yz, 0.30);
    float a2 = atan(k.x, k.z);
    float cowl = length(vec2(length(k.xz) - 0.74, k.y*0.85)) - (0.25 + 0.03*sin(a2*7.0) + 0.015*sin(a2*17.0 + 1.0));
    cl = smin(cl, cowl, 0.18);
    cl = smin(cl, sdEllipsoid(p - vec3(0.0, -0.72, -0.98), vec3(0.62, 0.50, 0.42)), 0.20);
    cloak = cl;
}

// ---------------------------------------------------------------- sickles

const vec2  SK_C   = vec2(2.30, 0.20);
const float SK_R   = 0.98;
const float SK_MID = 0.8290;   // 47.5 deg
const float SK_HS  = 2.0508;   // 117.5 deg
const float SK_Z   = -0.95;

vec3 sickleLocal(vec3 p){
    vec3 q = vec3(abs(p.x), p.y, p.z - SK_Z);
    return vec3(rotTo(q.xy - SK_C, SK_MID), q.z);
}
float sickleW(float t){ return max(mix(0.065, 0.15, smoothstep(0.0, 0.28, t))*(1.0 - pow(t, 2.6)), 0.003); }

vec2 mapSickle(vec3 p){
    vec3 l = sickleLocal(p);
    float ac = clamp(atan(l.y, l.x), -SK_HS, SK_HS);
    float t = (ac + SK_HS)/(2.0*SK_HS);
    float w = sickleW(t);
    float d2 = length(l.xy - vec2(cos(ac), sin(ac))*(SK_R - w)) - w;
    float r = length(l.xy);
    float th = 0.016 + 0.04*smoothstep(SK_R - 2.0*w, SK_R, r);
    vec2 dd = vec2(d2, abs(l.z) - th);
    float blade = min(max(dd.x, dd.y), 0.0) + length(max(dd, 0.0));

    vec2 root = vec2(cos(-SK_HS), sin(-SK_HS))*(SK_R - 0.065);
    vec2 tang = vec2(sin(-SK_HS), -cos(-SK_HS));
    float hd = sdCapsule(l, vec3(root - tang*0.05, 0.0), vec3(root + tang*1.90, 0.0), 0.055);
    hd = min(hd, sdCapsule(l, vec3(root + tang*0.02, 0.0), vec3(root + tang*0.16, 0.0), 0.078));
    return opU(vec2(blade*0.9, 5.0), vec2(hd, 6.0));
}
// x: closeness to the cutting edge, y: position across the blade 0 (edge) .. 1 (spine)
vec2 bladeInfo(vec3 p){
    vec3 l = sickleLocal(p);
    float ac = clamp(atan(l.y, l.x), -SK_HS, SK_HS);
    float w = sickleW((ac + SK_HS)/(2.0*SK_HS));
    float r = length(l.xy);
    return vec2(smoothstep(0.05, 0.0, abs(r - (SK_R - 2.0*w))), clamp((r - (SK_R - 2.0*w))/(2.0*w), 0.0, 1.0));
}

// ------------------------------------------------------------------ scene

vec2 map(vec3 p){
    vec2 res = vec2(1e4, 0.0);

    float bw = length(p - vec3(0.0, -0.55, -0.30)) - 2.75;
    if (bw < 0.25) {
        vec3 ph = toHead(p);
        float hf; vec2 parts;
        sdHead(ph, hf, parts);
        float nf, cloak;
        sdBody(p, nf, cloak);
        res = vec2(smin(hf, nf, 0.15), 1.0);
        res = opU(res, parts);
        if (uOptA.x > 0.5) cloak = smin(cloak, sdHood(ph), 0.08);
        res = opU(res, vec2(cloak, 4.0));
    } else {
        res = vec2(bw + 0.15, 0.0);
    }

    if (uOptA.y > 0.5) {
        float bs = length(vec3(abs(p.x) - 1.95, p.y + 0.15, p.z - SK_Z)) - 1.80;
        if (bs < 0.25) res = opU(res, mapSickle(p));
        else res = opU(res, vec2(bs + 0.15, 0.0));
    }
    return res;
}

vec3 calcNormal(vec3 p){
    vec3 n = vec3(0.0);
    for (int i = ZERO; i < 4; i++){
        vec3 e = 0.5773*(2.0*vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
        n += e*map(p + 0.0025*e).x;
    }
    return normalize(n);
}

float softShadow(vec3 ro, vec3 rd){
    float res = 1.0, t = 0.03;
    for (int i = ZERO; i < 26; i++){
        float h = map(ro + rd*t).x;
        res = min(res, 9.0*h/t);
        t += clamp(h, 0.025, 0.25);
        if (res < 0.01 || t > 3.5) break;
    }
    return clamp(res, 0.0, 1.0);
}

float calcAO(vec3 p, vec3 n){
    float occ = 0.0, sca = 1.0;
    for (int i = ZERO; i < 5; i++){
        float h = 0.02 + 0.11*float(i);
        occ += (h - map(p + h*n).x)*sca;
        sca *= 0.9;
    }
    return clamp(1.0 - 1.6*occ, 0.0, 1.0);
}

// ------------------------------------------------------------- background

const vec2  HALO_C = vec2(0.0, 0.34);
const float HALO_R = 1.34;

vec3 background(vec2 w){
    float W = 0.0, R = 0.0, G = 0.0;
    float t = uTime;
    vec2 hv = w - HALO_C;
    float hd = length(hv);

    // drifting haze in sparse patches; the glyph pass turns it into thin strokes
    vec2 fp = w*vec2(0.42, 1.10) + vec2(t*0.012, 0.0);
    float f1 = fbm(fp*1.2 + vec2(0.0, t*0.015));
    float f2 = fbm(fp*2.3 + f1*1.8 - vec2(t*0.02, 0.0));
    float haze = smoothstep(0.44, 0.80, f2);
    float fog = haze*(0.010 + 0.034*f1)*(0.55 + 1.4*exp(-hd*hd*0.09));
    fog *= 0.35 + 0.65*smoothstep(-2.6, -0.4, w.y);
    R += fog*uOptB.z;

    float haloLight = 0.0;
    if (uOptA.z > 0.5) {
        float ang = atan(hv.x, hv.y);                                // 0 at the top
        float spec = texture(uSpec, vec2(abs(ang)/PI*0.85 + 0.02, 0.5)).r;
        float outD = max(hd - HALO_R, 0.0);
        float ra = vnoise(vec2(ang*26.0, t*0.20));
        float rb = vnoise(vec2(ang*61.0 + 5.0, t*0.33));
        float rays = pow(ra, 5.0)*2.6 + pow(rb, 7.0)*2.2;
        float corona = exp(-outD*9.0)*0.26 + rays*exp(-outD*(2.6 - 1.4*ra))*0.50;
        float reach = 0.05 + spec*0.80;
        float bars = smoothstep(reach, reach*0.6, outD)*smoothstep(0.03, 0.14, spec)*0.50;
        float ring = exp(-pow((hd - HALO_R)/0.026, 2.0));
        float pulse = 1.0 + 0.6*uAudio.x;
        if (uOptA.z < 1.5) {                                         // eclipse
            float inside = smoothstep(HALO_R, HALO_R - 0.03, hd);
            R *= 1.0 - inside;
            R += (1.0 - inside)*(corona*pulse + bars);
            R += ring*1.1*pulse;
            W += ring*0.75;
            G += ring*0.55 + (1.0 - inside)*corona*0.2;
        } else {                                                     // blood moon
            float inside = smoothstep(HALO_R + 0.01, HALO_R - 0.01, hd);
            float limb = sqrt(max(1.0 - (hd*hd)/(HALO_R*HALO_R), 0.0));
            float maria = fbm(hv*1.6 + 4.0);
            float moon = (0.10 + 0.30*limb)*(0.45 + 0.9*maria)*pulse;
            R = mix(R + corona*pulse + bars, moon, inside);
            W += ring*0.25;
            G += inside*0.10 + (1.0 - inside)*corona*0.15;
        }
        haloLight = 1.0;
    }

    // forest: three layers of trunks, the centre stays clear
    if (uOptA.w > 0.5) {
        for (int i = 0; i < 3; i++){
            float fi = float(i);
            float sc = 0.85 + 0.65*fi;
            float x = (w.x + uPar.x*(0.10 + 0.22*fi))/sc + fi*7.31 + 3.17;
            float id = floor(x);
            float f = x - id - 0.5;
            float r1 = hash11(id*1.7 + fi*31.7), r2 = hash11(id*5.3 + fi*11.1), r3 = hash11(id*9.1 + fi*3.3);
            float yy = w.y/sc;
            float s = f - (r1 - 0.5)*0.50 - (r2 - 0.5)*0.10*yy - 0.014*sin(yy*2.3 + r1*30.0);
            float hw = (0.05 + 0.09*r2)*(1.0 - 0.09*yy);
            float dx = (abs(s) - hw)*sc;
            float excl = 1.75 + 0.85*fi;
            float m = smoothstep(0.01, -0.01, dx)*step(0.25, r3)*smoothstep(excl, excl + 0.3, abs(w.x));
            // birches: a pale round trunk with dark dashes, lit from the halo side
            float bark = vnoise(vec2(x*20.0, w.y*5.5 + fi*9.0));
            float mark = smoothstep(0.60, 0.74, vnoise(vec2(x*6.0 + id*3.7, w.y*8.5/sc + fi*5.0)));
            float u = clamp(s/hw, -1.0, 1.0);
            float cyl = clamp(0.20 + 0.80*(-u*sign(w.x)*0.75 + sqrt(1.0 - u*u)*0.55), 0.0, 1.0);
            float depth = 0.40 + 0.30*fi;
            float lum = (0.012 + (0.035 + 0.11*haloLight)*cyl*(0.7 + 0.5*bark))*(1.0 - 0.88*mark)*depth;
            R = mix(R, lum, m);
            W = mix(W, 0.0, m);
            G = mix(G, 0.0, m*0.7);
        }
    }
    return vec3(W, R, G);
}

// ---------------------------------------------------------------- weather

vec3 weather(vec2 sp, bool hit){
    float W = 0.0, R = 0.0, G = 0.0;
    float kind = uOptB.x, amount = uOptB.y, t = uTime;
    if (kind < 0.5 || amount <= 0.0) return vec3(0.0);
    vec2 texel = vec2(2.0*uAspect/uRes.x, 2.0/uRes.y);
    // a flake is one glyph whatever its size: with big glyphs there must be fewer of them
    float dens = clamp(uRes.y/270.0, 0.40, 1.25);
    for (int i = 0; i < 5; i++){
        float fi = float(i), fn = fi/4.0;
        if (hit && i < 3) continue;                                  // far layers stay behind the wolf
        if (kind < 2.5) {
            float sc = mix(13.0, 4.5, fn);
            vec2 p = sp*sc;
            float up = kind > 1.5 ? -1.0 : 1.0;                      // embers rise
            p.y += up*t*mix(0.10, 0.30, fn)*sc*0.5;
            p.x += t*0.045*sc*(0.5 + 0.3*fi) + sin(t*0.4 + fi*1.7)*0.30;
            vec2 id = floor(p), f = fract(p);
            vec2 h = hash22(id + fi*19.3);
            float on = step(1.0 - 0.30*amount*dens*dens, hash21(id*1.3 + fi*7.7));
            vec2 c = 0.2 + 0.6*h;
            c.x += 0.14*sin(t*(0.8 + h.x) + h.y*30.0);
            float rad = mix(0.62, 1.05, fn);
            float a = on*smoothstep(rad, rad*0.6, length((f - c)/sc/texel))*mix(0.28, 1.0, fn);
            if (kind > 1.5) {
                float fl = 0.55 + 0.45*sin(t*(3.0 + 5.0*h.x) + h.y*40.0);
                R += a*1.3*fl; W += a*0.25*fl*h.y; G += a*0.35*fl;
            } else {
                W += a;
            }
        } else {                                                      // rain: slanted dotted tracers
            vec2 r = rotTo(sp, -0.38);
            vec2 sc = vec2(mix(34.0, 14.0, fn), mix(2.6, 1.3, fn));
            vec2 p = r*sc;
            p.y += t*mix(2.2, 4.2, fn)*sc.y;
            vec2 id = floor(p), f = fract(p);
            vec2 h = hash22(id + fi*23.1);
            float on = step(1.0 - 0.24*amount*dens, hash21(id*1.7 + fi*5.1));
            float line = smoothstep(0.75, 0.35, abs(f.x - 0.2 - 0.6*h.x)/sc.x/texel.x);
            float seg = smoothstep(0.0, 0.08, f.y)*smoothstep(0.75, 0.6, f.y);
            float dots = step(0.42, fract(f.y*mix(7.0, 4.0, fn) + h.y));
            float a = on*line*seg*dots*mix(0.30, 1.0, fn);
            if (h.y > 0.72) R += a*1.2; else W += a*0.9;
        }
    }
    return vec3(W, R, G);
}

// ---------------------------------------------------------------- shading

vec3 shade(vec3 p, vec3 rd, float m){
    vec3 n = calcNormal(p);
    vec3 kl = normalize(vec3(-0.30, 0.52, 0.80));     // moonlight key, white, almost frontal: the face must read
    vec3 sl = normalize(vec3(0.0, -0.85, 0.50));      // red glow from below fills the undersides
    vec3 bl = normalize(vec3(0.0, 0.30, -1.0));       // back light, red

    float dif = clamp(dot(n, kl), 0.0, 1.0);
    float sh  = dif > 0.001 ? softShadow(p + n*0.012, kl) : 0.0;
    float ao  = calcAO(p, n);
    float sid = clamp(dot(n, sl)*0.8 + 0.2, 0.0, 1.0);
    float fre = pow(clamp(1.0 + dot(n, rd), 0.0, 1.0), 2.2);
    float rim = fre*clamp(0.65 + 0.7*dot(n, bl), 0.0, 1.0);
    float bass = uAudio.x;

    float W = 0.0, R = 0.0, G = 0.0;
    vec3 ph = toHead(p);

    if (m < 1.5) {                                                    // fur
        float head = smoothstep(-0.85, -0.55, p.y);
        vec3 dnH = normalize(ph - vec3(0.0, -0.15, 1.25));
        vec3 dnB = normalize(vec3(p.x*0.4, -1.0, 0.25));
        vec3 fpH = ph*17.0; fpH -= dnH*dot(fpH, dnH)*0.86;
        vec3 fpB = p*17.0;  fpB -= dnB*dot(fpB, dnB)*0.86;
        float stH = vnoise3(fpH)*0.65 + vnoise3(fpH*2.3 + 7.0)*0.35;
        float stB = vnoise3(fpB)*0.65 + vnoise3(fpB*2.3 + 7.0)*0.35;
        float st = mix(stB, stH, head);
        float alb = (0.72 + 0.34*st)*mix(0.45, 1.0, head);                   // the neck is greyer than the face

        vec3 q = vec3(abs(ph.x), ph.y, ph.z);
        vec2 eq = rotTo(q.xy - EYE_C, 0.40);                                 // eye frame, x runs to the outer corner
        float eyeD = length((eq - vec2(0.07, 0.015))/vec2(0.31, 0.125));
        float mask = smoothstep(1.0, 0.55, eyeD)*step(0.25, ph.z)*head;      // dark wedge of fur around each eye
        alb *= 1.0 - 0.90*mask;
        float earIn = 0.0;
        if (uOptA.x < 0.5) {                                          // inner ear
            float tw = ph.x < 0.0 ? uAnim.w : uAnim.z;
            earIn = smoothstep(0.035, 0.0, earInnerD(earFrame(q, tw)));
            alb *= 1.0 - 0.55*earIn;
        }

        float lit = dif*sh;
        // mostly flat white: the face has to read as one shape, only the markings and deep creases go dark
        W = alb*(lit*0.80 + 0.24*ao*ao + 0.02)*(1.0 - 0.88*earIn);
        R = alb*(sid*0.30*ao*(1.0 - lit) + rim*1.10 + 0.03*ao) + earIn*(0.50 + 0.40*lit)*(0.4 + 0.6*ao);

        // eyes: an emissive almond drawn on the socket, flat on top for a scowl
        float open = 1.0 - uAnim.x;
        float ex = eq.x/0.140;
        float lens = abs(eq.y)/((eq.y > 0.0 ? 0.034 : 0.068)*open + 1e-4) + ex*ex;
        float eye = smoothstep(1.0, 0.70, lens)*step(0.30, ph.z)*head;
        float core = smoothstep(1.0, 0.0, length(eq/vec2(0.080, 0.050)));
        float glow = 1.0 + 0.7*bass;
        float spill = length(q - vec3(EYE_C, 0.58));
        R += (0.25 + alb*0.35)*0.55*glow/(1.0 + 70.0*spill*spill)*open; // light spilled on the fur
        W = mix(W, 0.10 + 0.55*core*glow, eye);
        R = mix(R, 1.6*glow, eye);
        G += eye*(1.0 + 0.6*bass);
    } else if (m < 2.5) {                                             // nose
        vec3 rf = reflect(rd, n);
        W = 0.02*dif*sh + pow(clamp(dot(rf, kl), 0.0, 1.0), 18.0)*0.95;
        R = fre*0.55 + 0.008;
    } else if (m < 3.5) {                                             // teeth
        W = (0.50 + 0.65*dif*sh)*(0.5 + 0.5*ao);
    } else if (m < 4.5) {                                             // cloak
        float cn = vnoise3(p*vec3(9.0, 3.0, 9.0));
        float alb = 0.06 + 0.05*cn;
        // black cloth takes only the accent colour: dim white light would fall under the glyph threshold and punch holes
        float lit = dif*sh;
        // against the full moon the cloth turns into a silhouette, or it would melt into the disc
        float front = uOptA.z > 1.5 ? 0.22 : 1.0;
        W = 0.10*pow(lit, 6.0)*cn*front;
        R = 0.016*ao*(0.4 + cn)*front + rim*(0.80 + 0.5*(1.0 - front)) + alb*(lit*(1.2 + 1.6*lit) + sid*0.9*ao)*front;
    } else if (m < 5.5) {                                             // blade
        vec3 rf = reflect(rd, n);
        vec2 bi = bladeInfo(p);
        float sp1 = pow(clamp(dot(rf, kl), 0.0, 1.0), 30.0);
        float grind = vnoise(vec2(bi.y*9.0, atan(p.y - SK_C.y, abs(p.x) - SK_C.x)*14.0));
        // polished bevel at the edge, darker ground steel towards the spine
        W = 0.9*sp1*sh + bi.x + smoothstep(0.55, 0.10, bi.y)*0.55 + (0.06 + 0.22*grind*grind)*smoothstep(1.0, 0.75, bi.y);
        R = 0.03 + 0.08*grind + rim*0.9 + 0.14*smoothstep(0.6, 1.0, bi.y) + bi.x*0.5*bass;
        G += bi.x*0.25;
    } else {                                                          // handle
        float wood = vnoise(vec2(p.x*30.0 + p.y*14.0, p.y*3.0));
        W = 0.03*dif*sh;
        R = 0.03 + 0.09*dif*sh*(0.5 + wood) + rim*0.5 + 0.03*wood;
    }
    return vec3(W, R, G);
}

void main(){
    vec2 ndc = gl_FragCoord.xy/uRes*2.0 - 1.0;
    vec2 ss = vec2(ndc.x*uAspect, ndc.y);     // the screen, 2 units high
    vec2 sp = ss*uZoom;                       // the camera backs off on narrow screens; the weather does not

    const float FL = 3.35;
    vec3 ta = vec3(0.0, 0.19, -0.10);
    float yaw = uCam.x + uPar.x*0.045, pit = uCam.y + uPar.y*0.02;
    vec3 ro = ta + uCam.z*vec3(sin(yaw)*cos(pit), sin(pit), cos(yaw)*cos(pit));
    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    vec3 rd = normalize(sp.x*uu + sp.y*vv + FL*ww);

    float t = max(uCam.z - 3.6, 0.1);
    float m = 0.0;
    for (int i = ZERO; i < 96; i++){
        vec2 h = map(ro + rd*t);
        if (h.x < 0.0012*t) { m = h.y; break; }
        t += h.x*0.85;
        if (t > uCam.z + 6.0) break;
    }

    vec3 col;
    if (m > 0.5) {
        col = shade(ro + rd*t, rd, m);
    } else {
        vec2 w = sp*(uCam.z/FL) + ta.xy - uPar*vec2(0.10, 0.05);
        col = background(w);
    }
    col += weather(ss, m > 0.5);

    fragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
}`;

/* ----------------------------------------------------------------- select */

const SELECT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

out vec4 fragColor;

uniform sampler2D uScene;
uniform sampler2D uShapes;   // glyphCount x 2, six shape components per glyph
uniform int   uGlyphs;
uniform float uTime;
uniform vec4  uTune;         // white gamma, contrast, sample noise (negative = dither), grain
uniform vec4  uDens;         // accent gamma, accent weight, glyph jitter, unused
uniform vec4  uTone;         // white glyphs: colour floor, gain, gamma; shimmer rate
uniform vec4  uToneR;        // accent glyphs: colour floor, gain, gamma

float hash31(vec3 p3){ p3 = fract(p3*0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y)*p3.z); }

void main(){
    ivec2 cell = ivec2(gl_FragCoord.xy);
    vec2 cf = vec2(cell);

    float v[6];
    float wsum = 0.0, rsum = 0.0, lmax = 0.0, lsum = 0.0, dmax = 0.0, dmin = 1.0;
    for (int j = 0; j < 6; j++){
        vec4 s = texelFetch(uScene, cell*ivec2(2, 3) + ivec2(j & 1, j >> 1), 0);
        s *= s;
        float lum = min(s.r + 0.75*s.g, 1.0);
        wsum += s.r; rsum += s.g; lsum += lum; lmax = max(lmax, lum);
        // white light sets the tone; accent light is drawn denser so dim red still reads as texture
        float d = min(pow(s.r, uTune.x) + uDens.y*pow(s.g, uDens.x), 1.0);
        v[j] = d; dmax = max(dmax, d); dmin = min(dmin, d);
    }
    float flat_ = 1.0 - smoothstep(0.25, 0.75, (dmax - dmin)/max(dmax, 1e-3));   // 1 where the cell is evenly lit

    // per-cell seed that re-rolls a few times a second, every cell on its own phase
    float ph = hash31(vec3(cf, 3.7));
    float seed = floor(uTime*uTone.w + ph*7.0);

    for (int j = 0; j < 6; j++){
        float d = v[j];
        if (dmax > 1e-4) d = dmax*pow(d/dmax, uTune.y);                 // sharpen the shape inside the cell
        float nz = hash31(vec3(cf + float(j)*17.0, seed)) - 0.5;
        d += uTune.z < 0.0 ? nz : nz*uTune.z*(0.20 + d);
        v[j] = max(d, 0.0);
    }
    // grain: rare specks in the dark
    float gr = hash31(vec3(cf.yx + 91.0, floor(uTime*uTone.w*0.5 + ph*5.0)));
    if (gr > 1.0 - 0.02*uTune.w) {
        int k = int(hash31(vec3(cf, seed + 9.0))*5.99);
        v[k] += 0.30;
        lmax = max(lmax, 0.02);
    }

    vec3 va = vec3(v[0], v[1], v[2]);
    vec3 vb = vec3(v[3], v[4], v[5]);
    float dmean = min((va.x + va.y + va.z + vb.x + vb.y + vb.z)/6.0, 1.0);
    float jit = uDens.z*(0.35 + 0.65*dmean)*mix(0.12, 1.0, flat_);     // edges and lone specks keep their shape
    float best = 1e9;
    int bi = 0;
    for (int g = 0; g < uGlyphs; g++){
        vec3 a = texelFetch(uShapes, ivec2(g, 0), 0).rgb - va;
        vec3 b = texelFetch(uShapes, ivec2(g, 1), 0).rgb - vb;
        // a little random penalty per glyph: near-equal candidates take turns
        float dist = dot(a, a) + dot(b, b) + jit*hash31(vec3(cf, float(g)*1.37 + seed*0.11));
        if (dist < best) { best = dist; bi = g; }
    }

    float lc = mix(lsum/6.0, lmax, 0.5);
    float rf = rsum*0.75/(wsum + rsum*0.75 + 1e-4);
    float tint = smoothstep(0.40, 0.60, rf);
    // white glyphs stay bright and let density carry the tone; accent glyphs may sink into the dark
    float bright = mix(clamp(uTone.x + uTone.y*pow(lc, uTone.z), 0.0, 1.0),
                       clamp(uToneR.x + uToneR.y*pow(lc, uToneR.z), 0.0, 1.0), tint);
    fragColor = vec4(float(bi)/255.0, bright, tint, 1.0);
}`;

/* -------------------------------------------------------------- composite */

const COMPOSITE = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

out vec4 fragColor;

uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform sampler2D uScene;
uniform vec2  uCellPx;
uniform ivec2 uGrid;
uniform vec2  uOrigin;
uniform int   uAtlasCols;
uniform vec3  uAccent;
uniform vec3  uInk;
uniform vec4  uFx;      // glow, vignette, time, master

void main(){
    vec2 px = gl_FragCoord.xy - uOrigin;
    vec2 cf = floor(px/uCellPx);
    ivec2 cell = ivec2(cf);
    vec2 grid = vec2(uGrid);
    vec2 guv = px/(grid*uCellPx);
    vec3 col = vec3(0.0);

    if (cell.x >= 0 && cell.y >= 0 && cell.x < uGrid.x && cell.y < uGrid.y) {
        vec4 c = texelFetch(uCells, cell, 0);
        int gi = int(c.r*255.0 + 0.5);
        ivec2 cp = ivec2(uCellPx);
        ivec2 local = clamp(ivec2(px - cf*uCellPx), ivec2(0), cp - 1);
        ivec2 ac = ivec2(gi % uAtlasCols, gi / uAtlasCols);
        float a = texelFetch(uAtlas, ac*cp + local, 0).r;
        col = mix(uInk, uAccent, c.b)*c.g*a;

        vec3 g = textureLod(uScene, guv, 2.0).rgb*0.20 + textureLod(uScene, guv, 3.0).rgb*0.30
               + textureLod(uScene, guv, 4.0).rgb*0.30 + textureLod(uScene, guv, 5.0).rgb*0.20;
        col += uAccent*g.b*g.b*uFx.x;
    }

    vec2 v = (guv*2.0 - 1.0)*vec2(0.62, 0.80);
    col *= 1.0 - uFx.y*smoothstep(0.35, 1.25, dot(v, v));
    fragColor = vec4(col*uFx.w, 1.0);
}`;

/* ------------------------------------------------------- debug: raw scene */

const SHOW = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 fragColor;
uniform sampler2D uScene;
uniform vec2 uScreen;
uniform vec3 uAccent;
void main(){
    vec4 s = texture(uScene, gl_FragCoord.xy/uScreen);
    s *= s;
    vec3 col = vec3(s.r) + uAccent*s.g + uAccent*s.b*0.25;
    fragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0/2.2)), 1.0);
}`;

return { VERT, SCENE, SELECT, COMPOSITE, SHOW };
})();
