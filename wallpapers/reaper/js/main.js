/* lobo / reaper — a wolf ray-marched into ASCII.
 * No network, no storage: reads only the cursor position and the spectrum Wallpaper Engine hands over.
 */
'use strict';

(() => {

const S = window.LOBO_SHADERS;
const qs = new URLSearchParams(location.search);
const qNum  = (k, d) => (qs.has(k) && isFinite(parseFloat(qs.get(k)))) ? parseFloat(qs.get(k)) : d;
const qFlag = (k, d) => qs.has(k) ? !['0', 'false', 'off'].includes(qs.get(k)) : d;

const WEATHER = { none: 0, snow: 1, embers: 2, rain: 3 };
const HALO = { none: 0, eclipse: 1, moon: 2 };

// everything the user can change from the Wallpaper Engine panel (query string overrides are for development)
const cfg = {
    accent:   [0.80, 0.045, 0.085],
    ink:      [0.96, 0.96, 0.96],
    cell:     qNum('cell', 0),           // glyph width in px, 0 = from the screen size
    style:    qs.get('style') || 'ascii',
    hood:     qFlag('hood', false),
    sickles:  qFlag('sickles', true),
    halo:     qs.get('halo') || 'eclipse',
    forest:   qFlag('forest', true),
    weather:  qs.get('weather') || 'snow',
    amount:   qNum('amount', 1),
    fog:      qNum('fog', 1),
    tracking: qFlag('tracking', true),
    audio:    qFlag('audio', true),
    shimmer:  qNum('shimmer', 0.5),
    grain:    qNum('grain', 0.5),
    glow:     qNum('glow', 0.6),
    vignette: qNum('vignette', 0.55),
    fps:      qNum('fps', 60),           // Wallpaper Engine overrides this with its own limit; 0 = every display frame
};

const DEV = {
    still:  qs.has('t'),                 // freeze time: deterministic frames for screenshots
    t:      qNum('t', 0),
    mx:     qNum('mx', NaN),
    my:     qNum('my', NaN),
    debug:  qs.get('debug') || '',       // 'scene' shows the raw ray-marched buffer
    camYaw: qNum('cy', 0),
    camPit: qNum('cp', 0),
    camDist: qNum('cd', 5.4),
    zoom:   qNum('zoom', NaN),           // overrides the zoom-out picked from the screen shape
    simAudio: qs.get('audio') === 'sim',
    jaw:    qNum('jaw', NaN),
    blink:  qNum('blink', NaN),
    // text overlay with what the host actually feeds the page: ?hud=1, or window.LOBO_HUD = true before this script
    hud:    qFlag('hud', false) || window.LOBO_HUD === true,
};
const seen = { user: 0, general: 0, audio: 0, mouse: 0, keys: '' };

// how scene light becomes glyphs: density curves for white and accent light, then the colour curve
const T = {
    gw: qNum('gw', 1.70), contrast: qNum('contrast', 1.3), noise: qNum('noise', 0.04),
    gr: qNum('gr', 0.50), kr: qNum('kr', 0.75), jitter: qNum('jitter', 0.16),
    floor: qNum('floor', 0.50), gain: qNum('gain', 0.62), gamma: qNum('gamma', 0.50),
    floorR: qNum('floorR', 0.20), gainR: qNum('gainR', 1.10), gammaR: qNum('gammaR', 0.60),
};

const canvas = document.getElementById('gl');
const errBox = document.getElementById('err');
function fail(msg){
    console.error(msg);
    if (errBox) { errBox.textContent = String(msg); errBox.style.display = 'block'; }
}

const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
});
if (!gl) { fail('WebGL2 is not available'); return; }

// ------------------------------------------------------------------ GL utils

function compile(type, src, name){
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(name + ': ' + gl.getShaderInfoLog(sh));
    }
    return sh;
}
function program(fs, name){
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, S.VERT, name + '.vert'));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs, name + '.frag'));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    const cache = {};
    return { p, u: n => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n))) };
}

let P;
try {
    P = {
        scene: program(S.SCENE, 'scene'),
        select: program(S.SELECT, 'select'),
        composite: program(S.COMPOSITE, 'composite'),
        show: program(S.SHOW, 'show'),
    };
} catch (e) { fail(e.message); return; }

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.disable(gl.DEPTH_TEST);
gl.disable(gl.BLEND);
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

function makeTex(filterMin, filterMag){
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filterMin);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filterMag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
}
function makeTarget(w, h, mips){
    const tex = makeTex(mips ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST, mips ? gl.LINEAR : gl.NEAREST);
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h };
}
function dropTarget(t){ if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } }

// ------------------------------------------------------------------- glyphs

const ASCII = [' '];
for (let i = 33; i < 127; i++) ASCII.push(String.fromCharCode(i));
const FONT = '"Cascadia Mono", "Cascadia Code", Consolas, "Lucida Console", monospace';
const ATLAS_COLS = 16;

// The scene was drawn for 90 rows of letters across the short side of a 3440x1440 screen.
// "Auto" keeps that density on any screen: 6 px letters at 1080p, 8 at 1440p, 12 at 2160p.
function cellSize(W, H){
    const auto = Math.min(16, Math.max(5, Math.round(Math.min(W, H)/180)));
    const n = cfg.cell > 0 ? Math.max(4, Math.round(cfg.cell)) : auto;
    if (cfg.style === 'dots') { const w = n + (n & 1); return [w, w*1.5]; }   // square sub-cells
    return [n, n*2];
}

// Draws every glyph into an atlas and measures its shape: six coverage values on a 2x3 grid.
function buildGlyphs(cw, ch){
    const dots = cfg.style === 'dots';
    const N = dots ? 64 : ASCII.length;
    const rows = Math.ceil(N/ATLAS_COLS);
    const cv = document.createElement('canvas');
    cv.width = ATLAS_COLS*cw;
    cv.height = rows*ch;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#fff';

    const origin = i => [(i % ATLAS_COLS)*cw, (rows - 1 - Math.floor(i/ATLAS_COLS))*ch];  // rows pre-flipped for GL
    const shapes = new Float32Array(N*6);

    if (dots) {
        const sx = cw/2, sy = ch/3, pad = Math.max(1, Math.round(sx*0.14));
        for (let i = 0; i < N; i++) {
            const [ox, oy] = origin(i);
            for (let j = 0; j < 6; j++) {
                if (!(i >> j & 1)) continue;
                const jx = j & 1, jy = j >> 1;
                ctx.fillRect(Math.round(ox + jx*sx) + pad, Math.round(oy + (2 - jy)*sy) + pad,
                             Math.round(sx) - pad, Math.round(sy) - pad);
                shapes[i*6 + j] = 1;
            }
        }
    } else {
        const fontPx = Math.min(cw/0.59, ch/1.18);
        ctx.font = `700 ${fontPx}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        const cap = ctx.measureText('H');
        const capH = cap.actualBoundingBoxAscent || fontPx*0.7;
        const base = Math.round(ch/2 + capH/2 + ch*0.01);
        for (let i = 0; i < N; i++) {
            const [ox, oy] = origin(i);
            ctx.save();
            ctx.beginPath();
            ctx.rect(ox, oy, cw, ch);
            ctx.clip();
            ctx.fillText(ASCII[i], ox + cw/2, oy + base);
            ctx.restore();
        }
        const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
        // The three sample rows cover the body of the letters (cap height plus a little),
        // not the whole cell: otherwise nothing but "$Q@" would count as dense at the bottom.
        const zt = base - capH - fontPx*0.06, zh = (base + fontPx*0.10 - zt)/3;
        const rx = cw*0.36, ry = zh*0.72;
        for (let i = 0; i < N; i++) {
            const [ox, oy] = origin(i);
            for (let j = 0; j < 6; j++) {
                const jx = j & 1, jy = j >> 1;                      // jy = 0 is the bottom row
                const mx = ox + (jx + 0.5)*cw/2, my = oy + zt + (2 - jy + 0.5)*zh;
                let sum = 0, ws = 0;
                for (let y = oy; y < oy + ch; y++) for (let x = ox; x < ox + cw; x++) {
                    const dx = (x + 0.5 - mx)/rx, dy = (y + 0.5 - my)/ry;
                    const w = 1 - (dx*dx + dy*dy);
                    if (w > 0) { sum += w*img[(y*cv.width + x)*4]/255; ws += w; }
                }
                shapes[i*6 + j] = sum/ws;
            }
        }
        // 1.0 means "as dense as the heavy letters", row by row; odd ones like "_" simply clip
        const DENSE = '@MW#B8&%$Q';
        const norm = [0, 0, 0];
        for (const chr of DENSE) {
            const i = ASCII.indexOf(chr);
            for (let j = 0; j < 6; j++) norm[j >> 1] += shapes[i*6 + j]/(2*DENSE.length);
        }
        for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) {
            shapes[i*6 + j] = Math.min(1, shapes[i*6 + j]/(norm[j >> 1] || 1));
        }
    }

    const atlas = makeTex(gl.NEAREST, gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const data = new Uint8Array(N*2*4);
    for (let g = 0; g < N; g++) for (let j = 0; j < 6; j++) {
        data[((j < 3 ? 0 : N) + g)*4 + (j % 3)] = Math.round(Math.min(1, shapes[g*6 + j])*255);
    }
    const shapeTex = makeTex(gl.NEAREST, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return { atlas, shapeTex, count: N, canvas: cv, shapes };
}

// ------------------------------------------------------------------- layout

let L = null;        // current layout: sizes, targets, glyphs
let layoutKey = '';

function layout(){
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(window.innerWidth*dpr));
    const H = Math.max(1, Math.round(window.innerHeight*dpr));
    const [cw, ch] = cellSize(W, H);
    const key = [W, H, cw, ch, cfg.style, DEV.debug].join(':');
    if (key === layoutKey) return;
    layoutKey = key;

    if (L) {
        dropTarget(L.scene); dropTarget(L.cells);
        gl.deleteTexture(L.glyphs.atlas); gl.deleteTexture(L.glyphs.shapeTex);
    }
    canvas.width = W;
    canvas.height = H;
    const cols = Math.max(1, Math.floor(W/cw)), rows = Math.max(1, Math.floor(H/ch));
    const debug = DEV.debug === 'scene';
    const sw = debug ? Math.ceil(W/2) : cols*2, sh = debug ? Math.ceil(H/2) : rows*3;
    const aspect = debug ? W/H : (cols*cw)/(rows*ch);
    // The frame was set up on 21:9. Narrower screens back the camera off until the sickles fit in the width
    // (16:9 -> 1.15, 16:10 -> 1.28); a portrait screen stops at 1.9 and keeps the wolf large.
    const zoom = isFinite(DEV.zoom) ? DEV.zoom : Math.min(1.9, Math.max(1, 2.05/aspect));
    L = {
        W, H, cw, ch, cols, rows, aspect, zoom,
        ox: Math.floor((W - cols*cw)/2), oy: Math.floor((H - rows*ch)/2),
        scene: makeTarget(sw, sh, true),
        cells: makeTarget(cols, rows, false),
        glyphs: buildGlyphs(cw, ch),
    };
}

// -------------------------------------------------------------------- audio

const specRaw = new Float32Array(64);
const spec = new Float32Array(64);
const specBytes = new Uint8Array(64);
const specTex = makeTex(gl.LINEAR, gl.LINEAR);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 1, 0, gl.RED, gl.UNSIGNED_BYTE, specBytes);
const audio = { bass: 0, mid: 0, high: 0, level: 0, peak: 0.3, last: -1e9 };

function onAudio(a){
    if (!a || a.length < 128) return;
    for (let i = 0; i < 64; i++) specRaw[i] = Math.max(a[i], a[i + 64]);
    audio.last = performance.now();
    seen.audio++;
}

function updateAudio(t, dt){
    const live = cfg.audio && (DEV.simAudio || performance.now() - audio.last < 1500);
    if (DEV.simAudio) {
        const beat = Math.pow(Math.max(0, Math.sin(t*Math.PI*2.0)), 6);
        for (let i = 0; i < 64; i++) {
            specRaw[i] = Math.max(0, (i < 8 ? beat*0.9 : 0.35*Math.exp(-i/22))*(0.6 + 0.4*Math.sin(t*3 + i*1.7)));
        }
    }
    let mx = 0;
    for (let i = 0; i < 64; i++) mx = Math.max(mx, specRaw[i]);
    audio.peak = Math.max(audio.peak*Math.pow(0.6, dt), mx, 0.12);
    const gain = live ? 1/audio.peak : 0;
    const up = 1 - Math.pow(1e-5, dt), down = 1 - Math.pow(0.02, dt);
    let b = 0, m = 0, h = 0;
    for (let i = 0; i < 64; i++) {
        const target = Math.min(1, specRaw[i]*gain);
        spec[i] += (target - spec[i])*(target > spec[i] ? up : down);
        specBytes[i] = Math.round(spec[i]*255);
        if (i < 5) b += spec[i]/5; else if (i < 24) m += spec[i]/19; else h += spec[i]/40;
    }
    audio.bass = b; audio.mid = m; audio.high = h; audio.level = (b + m + h)/3;
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, specTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, specBytes);
}

// ---------------------------------------------------------------- animation

const mouse = { x: 0, y: 0, last: -1e9 };
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX/window.innerWidth*2 - 1;
    mouse.y = 1 - e.clientY/window.innerHeight*2;
    mouse.last = performance.now();
    seen.mouse++;
});

const A = {
    look: [0, 0], vel: [0, 0], par: [0, 0],
    blink: 0, blinkAt: 2.5, blinkT: -1,
    ear: [0, 0], earAt: 4, earT: -1, earSide: 0,
    jaw: 0.02,
};
const rnd = (a, b) => a + Math.random()*(b - a);

function updateAnim(t, dt){
    // where to look: the cursor while it moves, a slow wander when it rests
    let tx = 0.26*Math.sin(t*0.21) + 0.12*Math.sin(t*0.53 + 1.0);
    let ty = 0.10*Math.sin(t*0.17 + 2.0);
    if (isFinite(DEV.mx)) { tx = DEV.mx; ty = isFinite(DEV.my) ? DEV.my : 0; }
    else if (cfg.tracking) {
        const idle = (performance.now() - mouse.last)/1000;
        const k = 1 - Math.min(1, Math.max(0, (idle - 5)/3));
        tx += (mouse.x - tx)*k;
        ty += (mouse.y - ty)*k;
    }

    if (DEV.still) {
        A.look = [tx, ty]; A.par = [tx, ty];
        A.blink = isFinite(DEV.blink) ? DEV.blink : 0;
        A.jaw = isFinite(DEV.jaw) ? DEV.jaw : 0.02;
        return;
    }

    // a heavy head on a spring: slightly underdamped so it settles with a nod
    const K = 34, C = 10.5;
    for (let i = 0; i < 2; i++) {
        const target = i ? ty : tx;
        A.vel[i] += (K*(target - A.look[i]) - C*A.vel[i])*dt;
        A.look[i] += A.vel[i]*dt;
        A.par[i] += (target - A.par[i])*(1 - Math.pow(0.02, dt));
    }

    if (t > A.blinkAt) { A.blinkT = t; A.blinkAt = t + rnd(3.5, 9); }
    const bp = (t - A.blinkT)/0.17;
    A.blink = bp >= 0 && bp <= 1 ? Math.pow(Math.sin(Math.PI*bp), 0.6) : 0;

    if (t > A.earAt) { A.earT = t; A.earSide = Math.random() < 0.5 ? 0 : 1; A.earAt = t + rnd(4, 11); }
    const ep = (t - A.earT)/0.38;
    const tw = ep >= 0 && ep <= 1 ? Math.sin(Math.PI*ep)*Math.sin(Math.PI*ep*2.0 + 0.4)*0.22 : 0;
    A.ear[0] = A.earSide === 0 ? tw : 0;
    A.ear[1] = A.earSide === 1 ? tw : 0;

    const jawTarget = 0.022 + 0.014*Math.sin(t*1.15) + audio.bass*0.11;
    A.jaw += (jawTarget - A.jaw)*(1 - Math.pow(0.001, dt));
}

function headMatrix(t){
    const yaw = A.look[0]*0.52;
    const pitch = 0.15 - A.look[1]*0.26 + (DEV.still ? 0 : 0.012*Math.sin(t*1.15));
    const roll = -A.look[0]*0.10 + (DEV.still ? 0 : 0.02*Math.sin(t*0.37));
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    const cz = Math.cos(roll), sz = Math.sin(roll);
    // Ry * Rx * Rz, column-major
    return new Float32Array([
        cy*cz + sy*sx*sz, cx*sz, -sy*cz + cy*sx*sz,
        -cy*sz + sy*sx*cz, cx*cz, sy*sz + cy*sx*cz,
        sy*cx, -sx, cy*cx,
    ]);
}

// ------------------------------------------------------------------- render

let frame = 0;
const stats = { ms: 0, frames: 0 };

function draw(){ gl.drawArrays(gl.TRIANGLES, 0, 3); }

function render(t, dt){
    layout();
    updateAudio(t, dt);
    updateAnim(t, dt);

    const dots = cfg.style === 'dots';
    const sc = P.scene;
    gl.bindFramebuffer(gl.FRAMEBUFFER, L.scene.fb);
    gl.viewport(0, 0, L.scene.w, L.scene.h);
    gl.useProgram(sc.p);
    gl.uniform2f(sc.u('uRes'), L.scene.w, L.scene.h);
    gl.uniform1f(sc.u('uAspect'), L.aspect);
    gl.uniform1f(sc.u('uZoom'), L.zoom);
    gl.uniform1f(sc.u('uTime'), t);
    gl.uniform1i(sc.u('uFrame'), frame);
    gl.uniformMatrix3fv(sc.u('uHead'), false, headMatrix(t));
    gl.uniform4f(sc.u('uAnim'), A.blink, A.jaw, A.ear[0], A.ear[1]);
    gl.uniform4f(sc.u('uAudio'), audio.bass, audio.mid, audio.high, audio.level);
    gl.uniform4f(sc.u('uOptA'), cfg.hood ? 1 : 0, cfg.sickles ? 1 : 0, HALO[cfg.halo] || 0, cfg.forest ? 1 : 0);
    gl.uniform4f(sc.u('uOptB'), WEATHER[cfg.weather] || 0, cfg.amount, cfg.fog, DEV.still ? 0 : 1);
    gl.uniform2f(sc.u('uPar'), A.par[0], A.par[1]);
    gl.uniform4f(sc.u('uCam'), DEV.camYaw, DEV.camPit, DEV.camDist, 0);
    gl.uniform1i(sc.u('uSpec'), 4);
    draw();

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, L.scene.tex);

    if (DEV.debug === 'scene') {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, L.W, L.H);
        gl.useProgram(P.show.p);
        gl.uniform1i(P.show.u('uScene'), 0);
        gl.uniform2f(P.show.u('uScreen'), L.W, L.H);
        gl.uniform3fv(P.show.u('uAccent'), cfg.accent);
        draw();
        return;
    }
    gl.generateMipmap(gl.TEXTURE_2D);

    const se = P.select;
    gl.bindFramebuffer(gl.FRAMEBUFFER, L.cells.fb);
    gl.viewport(0, 0, L.cols, L.rows);
    gl.useProgram(se.p);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, L.glyphs.shapeTex);
    gl.uniform1i(se.u('uScene'), 0);
    gl.uniform1i(se.u('uShapes'), 1);
    gl.uniform1i(se.u('uGlyphs'), L.glyphs.count);
    gl.uniform1f(se.u('uTime'), DEV.still ? DEV.t : t);
    gl.uniform4f(se.u('uTune'), T.gw, dots ? 1.0 : T.contrast, dots ? -1 : T.noise + 0.10*cfg.shimmer, cfg.grain);
    gl.uniform4f(se.u('uDens'), T.gr, T.kr, dots ? 0 : T.jitter + 0.22*cfg.shimmer, 0);
    gl.uniform4f(se.u('uTone'), T.floor, T.gain, T.gamma, DEV.still ? 0 : 4.0*cfg.shimmer);   // glyph re-rolls per second
    gl.uniform4f(se.u('uToneR'), T.floorR, T.gainR, T.gammaR, 0);
    draw();

    const co = P.composite;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, L.W, L.H);
    gl.useProgram(co.p);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, L.cells.tex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, L.glyphs.atlas);
    gl.uniform1i(co.u('uCells'), 2);
    gl.uniform1i(co.u('uAtlas'), 3);
    gl.uniform1i(co.u('uScene'), 0);
    gl.uniform2f(co.u('uCellPx'), L.cw, L.ch);
    gl.uniform2i(co.u('uGrid'), L.cols, L.rows);
    gl.uniform2f(co.u('uOrigin'), L.ox, L.oy);
    gl.uniform1i(co.u('uAtlasCols'), ATLAS_COLS);
    gl.uniform3fv(co.u('uAccent'), cfg.accent);
    gl.uniform3fv(co.u('uInk'), cfg.ink);
    gl.uniform4f(co.u('uFx'), cfg.glow, cfg.vignette, t, master);
    draw();
}

// A wallpaper runs for weeks, and float32 time in the shaders gets coarse after a day. So the clock counts only
// the time actually shown and starts over every few hours, behind a one-second dip to black.
const WRAP = 4*3600;
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a)/(b - a))); return k*k*(3 - 2*k); };
let paused = false, lastNow = 0, lastDraw = 0, clock = qNum('clock', 0), wraps = 0, master = 1;

function tick(now){
    requestAnimationFrame(tick);
    if (paused || document.hidden) { lastNow = now; return; }
    if (cfg.fps > 0 && now - lastDraw < 1000/cfg.fps - 1.5) return;
    const dt = Math.min(0.1, Math.max(0.0005, (now - lastNow)/1000));
    lastNow = now; lastDraw = now;
    let t = DEV.t;
    if (!DEV.still) {
        clock += dt;
        if (clock >= WRAP) {
            clock -= WRAP; wraps++;
            A.blinkAt -= WRAP; A.blinkT -= WRAP; A.earAt -= WRAP; A.earT -= WRAP;
        }
        t = clock;
        master = Math.min(1 - smooth(WRAP - 0.6, WRAP - 0.05, clock), wraps ? smooth(0.05, 0.6, clock) : 1);
    }
    const a = performance.now();
    try { render(t, dt); } catch (e) { fail(e.message); paused = true; return; }
    stats.ms += (performance.now() - a - stats.ms)*0.05;
    stats.frames = ++frame;
    if (DEV.hud) hud(now);
}

const hudState = { at: 0, frames: 0 };
function hud(now){
    if (now - hudState.at < 500) return;
    const fps = (frame - hudState.frames)*1000/(now - hudState.at);
    hudState.at = now; hudState.frames = frame;
    const age = v => v < 0 ? 'never' : ((performance.now() - v)/1000).toFixed(1) + ' s ago';
    const n2 = v => v.toFixed(2);
    errBox.style.display = 'block';
    errBox.style.font = '16px/1.5 Consolas, monospace';
    errBox.textContent =
        `fps ${fps.toFixed(1)} (limit ${cfg.fps})   js ${n2(stats.ms)} ms/frame   canvas ${L.W}x${L.H}   dpr ${window.devicePixelRatio}   `
      + `grid ${L.cols}x${L.rows} of ${L.cw}x${L.ch} px${cfg.cell > 0 ? '' : ' (auto)'}   zoom ${n2(L.zoom)}\n`
      + `mouse: ${seen.mouse} events, last ${age(mouse.last)}, at ${n2(mouse.x)} ${n2(mouse.y)}   look ${n2(A.look[0])} ${n2(A.look[1])}\n`
      + `audio: ${seen.audio} callbacks, last ${age(audio.last)}, level ${n2(audio.level)} bass ${n2(audio.bass)} peak ${n2(audio.peak)}\n`
      + `properties: ${seen.user} user / ${seen.general} general calls, last keys: ${seen.keys || '-'}\n`
      + `clock ${clock.toFixed(1)} s, restarts ${wraps}, brightness ${n2(master)}, next blink at ${A.blinkAt.toFixed(1)}`;
}

// --------------------------------------------------------- Wallpaper Engine

function parseColor(v, fallback){
    const c = String(v).trim().split(/\s+/).map(Number);
    return c.length === 3 && c.every(isFinite) ? c : fallback;
}

window.wallpaperPropertyListener = {
    applyUserProperties(p){
        seen.user++; seen.keys = Object.keys(p).join(' ');
        if (p.schemecolor) cfg.accent = parseColor(p.schemecolor.value, cfg.accent);
        if (p.inkcolor)    cfg.ink = parseColor(p.inkcolor.value, cfg.ink);
        if (p.style)       cfg.style = p.style.value;
        if (p.glyphsize)   cfg.cell = parseFloat(p.glyphsize.value) || 0;
        if (p.hood)        cfg.hood = !!p.hood.value;
        if (p.sickles)     cfg.sickles = !!p.sickles.value;
        if (p.halo)        cfg.halo = p.halo.value;
        if (p.forest)      cfg.forest = !!p.forest.value;
        if (p.weather)     cfg.weather = p.weather.value;
        if (p.amount)      cfg.amount = p.amount.value/100;
        if (p.fog)         cfg.fog = p.fog.value/100;
        if (p.tracking)    cfg.tracking = !!p.tracking.value;
        if (p.audio)       cfg.audio = !!p.audio.value;
        if (p.shimmer)     cfg.shimmer = p.shimmer.value/100;
        if (p.grain)       cfg.grain = p.grain.value/100;
        if (p.glow)        cfg.glow = p.glow.value/100;
        if (p.vignette)    cfg.vignette = p.vignette.value/100;
        if (p.hud) {       // not in project.json on purpose: a developer switch for the engine's applyProperties command
            DEV.hud = !!p.hud.value;
            if (!DEV.hud) errBox.style.display = 'none';
        }
    },
    applyGeneralProperties(p){
        seen.general++;
        if (p.fps) cfg.fps = p.fps;
    },
    setPaused(v){ paused = !!v; },
};

let audioHooked = false;
function hookAudio(){
    if (audioHooked || typeof window.wallpaperRegisterAudioListener !== 'function') return;
    window.wallpaperRegisterAudioListener(onAudio);
    audioHooked = true;
}
hookAudio();
window.addEventListener('load', hookAudio);

canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); paused = true; });
canvas.addEventListener('webglcontextrestored', () => location.reload());

window.__lobo = { cfg, DEV, A, audio, stats, get layout(){ return L; } };

if (qs.has('bench')) {
    // dev: average cost of a frame, printed on the page (tools/shot.py --bench N reads it back)
    const n = Math.max(1, qNum('bench', 60) | 0), px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    try {
        render(0, 1/60); sync();
        const a = performance.now();
        for (let i = 1; i <= n; i++) render(i/60, 1/60);
        sync();
        fail(`bench: ${((performance.now() - a)/n).toFixed(2)} ms/frame over ${n} frames, canvas ${L.W}x${L.H}, `
           + `scene ${L.scene.w}x${L.scene.h}, grid ${L.cols}x${L.rows} of ${L.cw}x${L.ch} px, zoom ${L.zoom.toFixed(2)}`);
    } catch (e) { fail(e.message); }
    return;
}
requestAnimationFrame(tick);

})();
