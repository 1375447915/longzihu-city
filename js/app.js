/* ==========================================================================
   郑州 · 04-JuBu 数字孪生城市展示系统  —  主程序
   Three.js r170 + GLTF 2.0 (EXT_mesh_gpu_instancing) + 本地 GLB，无外部依赖
   坐标：Z-up，1 单位 = 1 米，+X 东、+Y 北、+Z 上；原点 113.7991525°E, 34.790018°N
   ========================================================================== */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ------------------------------ 常量 --------------------------------------
const LON0 = 113.7991525;
const LAT0 = 34.790018;
const MX = 91520.72955905102;
const MY = 110936.7126626652;

const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString('zh-CN');

const PRESETS = [
  { key: 'ref_close',     name: '建筑写实近景',   icon: '✦', desc: '参考图同角度 · 湖心岛幕墙塔楼群', loc: [-330, 20, 330], target: [40, 440, 55], fov: 38 },
  { key: 'hero',          name: '鸟瞰主视角',     icon: '◈', desc: '核心高塔簇 · 中距鸟瞰', loc: [-1680, -1520, 470], target: [-820, -520, 45],  fov: 43 },
  { key: 'overview',      name: '全域规划鸟瞰',   icon: '▣', desc: '4.2×4.3 km 总览',       loc: [-1450, -6100, 3000], target: [120, 380, 0],    fov: 42 },
  { key: 'cbd',           name: '龙子湖全景 · 湖心岛', icon: '▤', desc: '西北高空俯瞰龙子湖环湖与湖心岛', loc: [-980, 1680, 520], target: [0, 420, 30], fov: 44 },
  { key: 'street_pingan', name: '街景 · 平安大道', icon: '⌖', desc: '1.78 m 人视向东',     loc: [548, 440.2, 1.78],  target: [1120, 497, 36],  fov: 29 },
  { key: 'street_mingli', name: '街景 · 明理路',   icon: '⌖', desc: '1.78 m 人视向北',     loc: [484.6, -70, 1.78],  target: [492, 720, 28],   fov: 30 },
  { key: 'topdown',       name: '龙子湖正射俯视', icon: '⊞', desc: '正交 3200 m 幅面 · 龙子湖居中', loc: [0, 380, 4200],  target: [0, 380, 0],  ortho: true },
];

const DEFAULT_PRESET = PRESETS.find(p => p.key === 'ref_close') || PRESETS[0];

const LAYERS = [
  { key: 'buildings', name: '建筑单体',          color: '#35d6f5', count: '874 栋',
    // 多材质建筑在 glTF 中导出为「建筑_xxx」Group + 子网格，需沿父链识别
    match: (o) => { let n = o; while (n) { if (n.name && n.name.startsWith('建筑_')) return true; n = n.parent; } return false; } },
  { key: 'roads',     name: '道路路面 · 人行道 · 高架桥', color: '#94aabd', count: '919.9 km', match: (o, p) => p.some(s => /^4[ABD]_/.test(s)) },
  { key: 'markings',  name: '标线 · 斑马线 · 信号灯', color: '#f5c16c', count: '422 / 64', match: (o, p) => p.some(s => /^4C_|^7C_/.test(s)) },
  { key: 'pads',      name: '地块硬质铺装',      color: '#c2b39d', count: '377 块',   match: (o, p) => p.includes('02_地块与铺装') },
  { key: 'water',     name: '龙子湖水域（真实湖岸线）', color: '#2a92c8', count: '1 湖 · 4 岛', match: (o, p) => p.includes('5A_核心区水域') },
  { key: 'greens',    name: '绿地 · 环湖公园 · 岛心绿心', color: '#49c97a', count: '430 块', match: (o, p) => p.includes('6A_绿地斑块') },
  { key: 'trees',     name: '乔木与灌木',        color: '#2d9e5b', count: '27,060 棵', match: (o, p) => p.includes('6B_乔木与灌木') },
  { key: 'cars',      name: '车辆',              color: '#e08a5a', count: '820 辆',   match: (o, p) => p.includes('7A_车辆') },
  { key: 'lamps',     name: '路灯',              color: '#ffe08a', count: '5,736 盏', match: (o, p) => p.includes('7B_路灯') },
  { key: 'facilities', name: '公园与街道设施', color: '#b79ce8', count: '1,529 处', match: (o, p) => /^设施_/.test(o.name) || p.some(s => /^7[C-Z]_/.test(s)) },
  { key: 'base',      name: '城市基底平面',      color: '#607482', count: '84 km',    match: (o) => o.name.startsWith('地表_城市基底') },
  { key: 'outer',     name: '远景城市延伸（环外）', color: '#7f9bb5', count: '—',      match: () => false },
];

const TIME_CFG = {
  day: {
    top: 0x2f7dc0, horizon: 0xd2e0ea, sunGlow: 0xffe7b8, az: 228, el: 31,
    sunColor: 0xfff4e2, sunInt: 2.9, hemiSky: 0xc8e4ff, hemiGround: 0x9aa0a6, hemiInt: 2.05, ambInt: 0.24,
    fog: 0xd2dfe8, fogDensity: 0.000045, exposure: 1.18, emissive: 0.6,
    ridgeFar: 0x9db2c6, ridgeNear: 0x8aa1b6, farGlow: 0.0,
  },
  dusk: {
    top: 0x27416c, horizon: 0xf0a66a, sunGlow: 0xff9e56, az: 258, el: 12,
    sunColor: 0xffa964, sunInt: 2.7, hemiSky: 0x9eb2d8, hemiGround: 0x6b5648, hemiInt: 1.15, ambInt: 0.16,
    fog: 0xd7a784, fogDensity: 0.000072, exposure: 1.14, emissive: 0.72,
    ridgeFar: 0x6b5668, ridgeNear: 0x4c3d52, farGlow: 0.35,
  },
  night: {
    top: 0x040c1c, horizon: 0x142338, sunGlow: 0x7fa8e8, az: 300, el: 42,
    sunColor: 0x8fb5f0, sunInt: 0.16, hemiSky: 0x2c4368, hemiGround: 0x10161f, hemiInt: 0.40, ambInt: 0.10,
    fog: 0x0a1524, fogDensity: 0.00006, exposure: 1.12, emissive: 1.30,
    ridgeFar: 0x081120, ridgeNear: 0x050b15, farGlow: 1.0,
  },
};

// ------------------------------ 全局状态 ----------------------------------
let renderer, scene, perspCam, orthoCam, activeCam, controls, skyMat, sun, hemi, amb, fog, gridHelper;
let waterUniforms = null, waterMaterial = null;
let root = null;
let buildingMeshes = [];
let BUILDINGS = [];
let triToBuilding = [];
let layerObjects = {};
let selected = null, selHelper = null;
let currentPreset = 'hero';
let currentTime = 'day';
let flyAnim = null;
let sceneMeta = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const tmpV = new THREE.Vector3();
let fpsFrames = 0, fpsLast = performance.now();

// ------------------------------ 路灯系统状态 -------------------------------
// 路灯（5736 盏，路网共享网格实例）：灯头自发光 + 地面光斑 + 灯头光晕 + 近景真实聚光灯光池，
// 全部由「路灯开关」与当前时段（夜间/黄昏）共同控制亮灭；聚光灯池固定 12 盏，避免切换时着色器重编译。
const LAMP = {
  on: true, level: 0, time: 'day', count: 0,
  px: null, py: null, hx: null, hy: null, hz: null, ax: null, ay: null,   // 灯池中心 / 灯头位置 / 灯臂方向
  headMat: null, parkMat: null, poolMat: null, poolMesh: null, glowMat: null, glowPts: null,
  spots: [], pickT: -1e9, anchor: new THREE.Vector3(),
  SPOT_K: 12, SPOT_INT: 210, SPOT_RANGE: 36, SPOT_ANGLE: 1.06,
  onBtn: null, stateEl: null,
};
window.__LAMP__ = LAMP;

// ------------------------------ 远景城市延伸状态 ---------------------------
const FAR = { ready: false, group: null, bldMats: [], ridgeMats: [], patchMat: null, lampMat: null, lampDots: null, bldCount: 0, lampCount: 0 };
window.__FAR__ = FAR;

// ------------------------------ 初始化 ------------------------------------
function init() {
  const vp = $('viewport');
  try {
    // 对数深度缓冲：km 级城市场景中让 20 mm 级地表分层在全距离都可分辨，消除 Z-fighting 闪烁
    renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('load-stage').textContent = '当前浏览器不支持 WebGL，请使用 Chrome / Edge 最新版打开';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  vp.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  fog = new THREE.FogExp2(0xc9d8e3, 0.000055);
  scene.fog = fog;

  // 物理感渐变天空穹顶（带太阳光晕 / 黄昏晚霞 / 夜间星空与城市光晕）
  // 天空穹顶不参与深度测试/写入（自定义着色器不含 logdepth chunk），永远作为最远背景
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x2f7dc0) },
      uHorizon: { value: new THREE.Color(0xd2e0ea) },
      uSun: { value: new THREE.Color(0xffe7b8) },
      uSunDir: { value: new THREE.Vector3(0, 0, 1) },
      uNight: { value: 0 },
      uCloud: { value: 0.30 },
      uTime: { value: 0 },
      uLinearOut: { value: 1 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop, uHorizon, uSun, uSunDir;
      uniform float uNight, uCloud, uTime, uLinearOut;
      varying vec3 vDir;
      float sHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = sHash(i);
        float b = sHash(i + vec2(1.0, 0.0));
        float c = sHash(i + vec2(0.0, 1.0));
        float d = sHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 5; i++) {
          v += a * vNoise(p);
          p = rot * p * 2.03 + 11.7;
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 sd = normalize(uSunDir);
        float h = clamp(d.z, 0.0, 1.0);
        float mu = clamp(dot(d, sd), -1.0, 1.0);
        float dayness = 1.0 - uNight;
        float duskK = smoothstep(0.0, 0.32, uNight) * (1.0 - smoothstep(0.50, 0.88, uNight));

        // 基础渐变（保留时段配置色）+ 地平线大气增亮
        vec3 col = mix(uHorizon, uTop, pow(h, 0.45));
        float hz = exp(-h * 6.0);
        col = mix(col, uHorizon * 1.08, hz * 0.20);

        // 大气散射：太阳方位的 Rayleigh / Mie 前向散射与日晕
        float phaseR = 0.75 * (1.0 + mu * mu);
        float g = 0.76;
        float phaseM = (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * mu, 1e-4), 1.5);
        float sunUp = smoothstep(-0.14, 0.22, mu + 0.14);
        col += uSun * (phaseM * 0.0055 + phaseR * 0.028) * (0.35 + 0.65 * dayness) * sunUp;
        float disc = smoothstep(0.99955, 0.99985, mu);
        float halo = pow(max(mu, 0.0), 700.0);
        col += uSun * (disc * 4.2 + halo * 0.42) * (0.5 + 0.5 * dayness);

        // 地平线城市光晕（夜色 / 黄昏）
        float az = atan(d.y, d.x);
        float glowVar = 0.62 + 0.24 * sin(az * 2.0 + 0.7) + 0.14 * sin(az * 5.0 - 1.3);
        col += vec3(0.95, 0.52, 0.24) * hz * 0.42 * uNight * glowVar;
        col += vec3(0.30, 0.42, 0.62) * hz * 0.24 * uNight;

        // 云层：平面投影 fbm + 太阳方向自阴影 + 时段染色
        if (d.z > 0.012) {
          vec2 uv = d.xy / (d.z + 0.14);
          uv *= vec2(1.0, 1.32);
          vec2 drift = vec2(uTime * 0.0045, uTime * 0.0018);
          float shape = fbm(uv * 0.55 + drift) * 0.74 + fbm(uv * 1.75 - drift * 1.6 + 13.0) * 0.26;
          float th = 0.585 - (uCloud - 0.30) * 0.32;
          float cl = smoothstep(th, th + 0.135, shape);
          float nSun = fbm((uv + sd.xy * 0.24) * 0.55 + drift);
          float lit = clamp((shape - nSun) * 2.1 + 0.55, 0.0, 1.0);
          vec3 clDark = mix(uTop * 0.62, uHorizon * 0.54, 0.45) * (0.50 + 0.45 * dayness);
          vec3 clLit = mix(vec3(0.97), uSun * 1.02 + 0.26, 0.38) * (0.82 + 0.22 * dayness);
          vec3 clCol = mix(clDark, clLit, lit) * (1.0 - 0.62 * uNight);
          clCol += vec3(0.58, 0.24, 0.09) * duskK * pow(max(mu, 0.0), 2.4) * lit * 0.75;
          clCol += vec3(0.20, 0.10, 0.06) * duskK * (1.0 - lit) * 0.35;
          float fade = smoothstep(0.012, 0.17, d.z);
          col = mix(col, clCol, cl * fade * 0.88);
        }

        // 夜间星空：高仰角稀疏微闪
        if (uNight > 0.45 && d.z > 0.10) {
          vec2 sp = d.xy / (d.z + 0.42) * 210.0;
          vec2 cell = floor(sp);
          vec2 fp = fract(sp) - 0.5;
          float rnd = sHash(cell);
          float tw = 0.55 + 0.45 * sin(rnd * 91.0 + cell.x * 3.1 + cell.y * 5.7);
          float star = smoothstep(0.10, 0.0, length(fp)) * step(0.9905, rnd) * smoothstep(0.10, 0.34, d.z);
          col += vec3(0.80, 0.86, 1.0) * star * tw * clamp((uNight - 0.45) * 2.0, 0.0, 1.0) * 0.85;
        }
        if (d.z < 0.0) col = mix(uHorizon, uTop * 0.65, clamp(-d.z * 2.0, 0.0, 1.0));
        if (uLinearOut > 0.5) col = pow(max(col, vec3(0.0)), vec3(2.2));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(26000, 32, 20), skyMat);
  sky.name = '天空穹顶';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);

  // ------------------------ 写实动态水面材质 ------------------------------
  // 以真实湖水光学为蓝本，全部在世界坐标线性空间合成：
  //   水深（岸线距离场）→ Beer-Lambert 式由浅滩青绿到深水蓝黑的体色衰减
  //   → Schlick 菲涅尔（F0≈0.02）混合天空/城市反射 → 多向风浪 + 阵风调制的波面法线
  //   → 太阳窄高光核 + 宽波光带（随细碎涟漪闪烁）→ 岸线浅滩亮带与细浪花
  //   → 夜景：湖面倒映城市灯火（近水平反射方向的暖色碎片）与月光波光
  const depthTex = new THREE.TextureLoader().load('./assets/water_depth.png?v=20261230a');
  depthTex.colorSpace = THREE.NoColorSpace;
  depthTex.wrapS = depthTex.wrapT = THREE.ClampToEdgeWrapping;
  depthTex.minFilter = depthTex.magFilter = THREE.LinearFilter;
  depthTex.generateMipmaps = false;
  waterUniforms = {
    uTime:      { value: 0 },
    uDepthMap:  { value: depthTex },
    uBounds:    { value: new THREE.Vector4(-1150, -650, 2350, 2100) },
    uSkyTop:    skyMat.uniforms.uTop,
    uSkyHorizon:skyMat.uniforms.uHorizon,
    uSunGlow:   skyMat.uniforms.uSun,
    uSunDir:    skyMat.uniforms.uSunDir,
    uDeep:      { value: new THREE.Color(0x123c50) },    // 深水：偏冷墨蓝
    uShallow:   { value: new THREE.Color(0x5d9c8c) },    // 浅滩：带绿的浅青
    uNight:     { value: 0 },
  };
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.06, metalness: 0.0,
  });
  waterMat.customProgramCacheKey = () => 'zz_water_realistic_v2';
  waterMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWaterWPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWaterWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uNight;
        uniform sampler2D uDepthMap;
        uniform vec4 uBounds;
        uniform vec3 uSkyTop, uSkyHorizon, uSunGlow, uSunDir, uDeep, uShallow;
        varying vec3 vWaterWPos;
        float wHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }
        float wNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
                     mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        // 多向风浪斜率场：5 组不同波长/方向的重力-张力波 + 2 层细碎涟漪，整体受阵风（低频噪声）调制
        vec2 waterGrad(vec2 p, float t) {
          float gust = 0.58 + 0.66 * wNoise(p * 0.0042 + vec2(t * 0.020, t * 0.014));
          vec2 g = vec2(0.0);
          g += vec2( 0.86,  0.51) * (0.060 * cos(dot(p, vec2( 0.86,  0.51)) * 0.190 + t * 0.62));
          g += vec2(-0.42,  0.91) * (0.048 * cos(dot(p, vec2(-0.42,  0.91)) * 0.360 + t * 0.85));
          g += vec2( 0.95, -0.31) * (0.038 * cos(dot(p, vec2( 0.95, -0.31)) * 0.640 + t * 1.18));
          g += vec2( 0.28,  0.96) * (0.030 * cos(dot(p, vec2( 0.28,  0.96)) * 1.080 + t * 1.55));
          g *= gust;
          float e = 0.45;
          float n0 = wNoise(p * 0.21 + vec2(t * 0.30, -t * 0.17));
          float nx = wNoise((p + vec2(e, 0.0)) * 0.21 + vec2(t * 0.30, -t * 0.17));
          float ny = wNoise((p + vec2(0.0, e)) * 0.21 + vec2(t * 0.30, -t * 0.17));
          g += vec2(nx - n0, ny - n0) * (0.060 / e);
          float m0 = wNoise(p * 0.62 - vec2(t * 0.52, t * 0.38));
          float mx = wNoise((p + vec2(0.30, 0.0)) * 0.62 - vec2(t * 0.52, t * 0.38));
          float my = wNoise((p + vec2(0.0, 0.30)) * 0.62 - vec2(t * 0.52, t * 0.38));
          g += vec2(mx - m0, my - m0) * (0.026 / 0.30);
          return g;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // 最终水体颜色在 opaque_fragment 前直接合成，这里只保留透明度
        diffuseColor.rgb = vec3(0.0);`)
      .replace('#include <opaque_fragment>', `
        // ============ 写实水体合成 ============
        vec2 wuv = clamp((vWaterWPos.xy - uBounds.xy) / uBounds.zw, vec2(0.002), vec2(0.998));
        float dep = texture2D(uDepthMap, wuv).r;                    // 0 岸边 → 1 ≥25m 深水
        float shoreMix = smoothstep(0.018, 0.60, dep);
        vec2 wg = waterGrad(vWaterWPos.xy, uTime);
        vec3 wN = normalize(vec3(-wg.x, -wg.y, 1.0));

        vec3 wV = normalize(cameraPosition - vWaterWPos);
        float wNdV = clamp(dot(wN, wV), 0.0, 1.0);
        vec3 wL = normalize(uSunDir);
        float wDay = 1.0 - uNight * 0.84;                           // 夜晚保留 16% 日间照度
        float wSunUp = clamp(wL.z, 0.0, 1.0);

        // --- 菲涅尔反射（Schlick，水体 F0 = 0.02） ---
        float wFres = 0.02 + 0.98 * pow(1.0 - wNdV, 5.0);
        vec3 wR = reflect(-wV, wN);
        wR.z = max(wR.z, 0.030);
        float rh = clamp(wR.z, 0.0, 1.0);
        vec3 wSky = mix(uSkyHorizon, uSkyTop, pow(rh, 0.55));
        float wSd = max(dot(wR, wL), 0.0);
        wSky += uSunGlow * pow(wSd, 9.0) * 0.42 * wDay;
        // 黄昏：反射天际暖霞
        wSky += vec3(0.95, 0.52, 0.26) * pow(1.0 - rh, 6.0) * 0.20 * (1.0 - abs(uNight - 0.45) / 0.45) * wDay;

        // --- 水体本色（深度衰减 + 大尺度色斑 + 波浪朝向的漫射明暗） ---
        float tintA = wNoise(vWaterWPos.xy * 0.0034 + vec2(1.7, 4.3));
        float tintB = wNoise(vWaterWPos.xy * 0.0110 + vec2(8.1, 2.2));
        vec3 bodyCol = mix(uShallow, uDeep, shoreMix);
        bodyCol *= 0.78 + 0.32 * tintA + 0.10 * tintB;
        bodyCol *= 0.66 + 0.58 * clamp(dot(wN, normalize(wL + vec3(0.0, 0.0, 0.85))), 0.0, 1.0);
        // 日光越斜（黄昏/夜间）水体越暗；夜间偏冷色调
        vec3 wBody = bodyCol * (0.36 + 0.95 * wSunUp) * wDay;
        wBody += uDeep * 0.20 * uNight;                              // 夜景微弱天光散射

        vec3 wCol = mix(wBody, wSky, clamp(wFres, 0.0, 1.0) * 0.96);

        // --- 太阳/月亮波光：窄高光核 + 宽波光带，被细碎涟漪打散成闪烁碎片 ---
        vec3 wH = normalize(wV + wL);
        float wNh = max(dot(wN, wH), 0.0);
        float wSpec = pow(wNh, 360.0) * 3.4 + pow(wNh, 58.0) * 0.30;
        float wSpark = wNoise(vWaterWPos.xy * 1.45 + vec2(uTime * 0.85, -uTime * 0.55));
        float wGlit = 0.10 + 1.0 * wSpark * wDay;     // 夜间压低波光闪烁，避免远距离噪点
        wCol += (uSunGlow * 0.95 + vec3(0.22)) * wSpec * wGlit * (0.55 + 0.90 * wSunUp);

        // --- 岸线：浅滩亮带（水下沙底上翻）与贴岸细浪花 ---
        float wEdge = 1.0 - smoothstep(0.0, 0.10, dep);
        float wFoamN = wNoise(vWaterWPos.xy * 0.30 + vec2(uTime * 0.42, -uTime * 0.30));
        float wFoam = (1.0 - smoothstep(0.0, 0.055, dep)) * smoothstep(0.40, 0.86, wFoamN);
        wCol += vec3(0.30, 0.40, 0.36) * wEdge * 0.22 * wDay;
        wCol += vec3(0.55, 0.66, 0.68) * wFoam * 0.34 * wDay;

        // --- 夜景：湖面倒映城市灯火（近水平反射方向的长条暖色倒影，随波纹轻晃） ---
        if (uNight > 0.01) {
          float n1 = wNoise(vWaterWPos.xy * vec2(0.016, 0.050) + vec2(uTime * 0.035, 0.0));
          float n2 = wNoise(vWaterWPos.xy * vec2(0.055, 0.17) + vec2(0.0, uTime * 0.06));
          float n3 = wNoise(vWaterWPos.xy * vec2(0.30, 0.85) + vec2(uTime * 0.26, -uTime * 0.17));
          float lowR = pow(1.0 - rh, 3.4);
          vec3 warm = vec3(1.00, 0.56, 0.24);
          vec3 cool = vec3(0.36, 0.50, 0.86);
          float shoreGlow = smoothstep(0.08, 0.42, dep) * (1.0 - smoothstep(0.42, 0.92, dep));
          // 竖向拉长的倒影条纹：低频亮斑 × 中频断续 × 细碎波纹明暗
          float colMask = smoothstep(0.52, 0.86, n1 * 0.62 + n2 * 0.38);
          float streak = colMask * (0.50 + 0.50 * smoothstep(0.30, 0.82, n3));
          vec3 reflCol = warm * (0.85 + 0.35 * n2) + cool * (0.55 * n1);
          wCol += reflCol * streak * uNight * (0.030 + 0.150 * lowR + 0.055 * shoreGlow);
          wCol += warm * uNight * lowR * 0.045;
          wCol += cool * uNight * pow(1.0 - wNdV, 7.0) * 0.035;
        }

        outgoingLight = wCol;
        #include <opaque_fragment>`);
  };
  waterMaterial = waterMat;

  // 相机（Z-up）
  const aspect = window.innerWidth / window.innerHeight;
  perspCam = new THREE.PerspectiveCamera(DEFAULT_PRESET.fov, aspect, 0.25, 60000);
  perspCam.up.set(0, 0, 1);
  perspCam.position.set(...DEFAULT_PRESET.loc);
  orthoCam = new THREE.OrthographicCamera(-1600 * aspect, 1600 * aspect, 1600, -1600, 1, 60000);
  orthoCam.up.set(0, 0, 1);
  const topoPreset = PRESETS.find(p => p.key === 'topdown') || PRESETS[PRESETS.length - 1];
  orthoCam.position.set(...topoPreset.loc);
  orthoCam.lookAt(...topoPreset.target);
  activeCam = perspCam;

  controls = new OrbitControls(activeCam, renderer.domElement);
  controls.target.set(...DEFAULT_PRESET.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI / 2 - 0.012;
  controls.minDistance = 8;
  controls.maxDistance = 12000;
  controls.autoRotateSpeed = 0.45;
  controls.update();

  // 光照
  hemi = new THREE.HemisphereLight(0xbcd8ff, 0x8a8275, 1.15);
  amb = new THREE.AmbientLight(0xffffff, 0.14);
  sun = new THREE.DirectionalLight(0xffe7c7, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const S = 2650;
  sun.shadow.camera.left = -S; sun.shadow.camera.right = S;
  sun.shadow.camera.top = S; sun.shadow.camera.bottom = -S;
  sun.shadow.camera.near = 100; sun.shadow.camera.far = 9500;
  scene.add(hemi, amb, sun, sun.target);

  // 辅助网格（默认关）
  gridHelper = new THREE.GridHelper(5000, 50, 0x35d6f5, 0x2a6b88);
  gridHelper.rotation.x = Math.PI / 2;
  gridHelper.position.z = 0.32;
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.22;
  gridHelper.material.depthWrite = false;
  gridHelper.visible = false;
  scene.add(gridHelper);

  applyTime('day');
  initUltraPipeline();
  buildStaticUI();
  bindUI();

  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  renderer.domElement.addEventListener('pointermove', onMove);
  renderer.domElement.addEventListener('wheel', () => { if (controls.autoRotate) setCruise(false); }, { passive: true });

  loadMetaAndModel();
  animate();
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight, a = w / h;
  perspCam.aspect = a; perspCam.updateProjectionMatrix();
  orthoCam.left = -1600 * a; orthoCam.right = 1600 * a;
  orthoCam.top = 1600; orthoCam.bottom = -1600; orthoCam.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (ULTRA.composer) ULTRA.composer.setSize(w, h);
}

// ------------------------------ 光照时段 ----------------------------------
function applyTime(key) {
  const c = TIME_CFG[key];
  if (!c) return;
  currentTime = key;
  const az = THREE.MathUtils.degToRad(c.az), el = THREE.MathUtils.degToRad(c.el);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
  sun.position.copy(dir).multiplyScalar(3400);
  sun.target.position.set(0, 0, 0);
  sun.color.setHex(c.sunColor);
  sun.intensity = c.sunInt;
  hemi.color.setHex(c.hemiSky);
  hemi.groundColor.setHex(c.hemiGround);
  hemi.intensity = c.hemiInt;
  amb.intensity = c.ambInt;
  // 天空着色器在“显示色数值”空间合成，输出前转线性交给 OutputPass（ACES + sRGB）
  skyMat.uniforms.uTop.value.setHex(c.top, THREE.LinearSRGBColorSpace);
  skyMat.uniforms.uHorizon.value.setHex(c.horizon, THREE.LinearSRGBColorSpace);
  skyMat.uniforms.uSun.value.setHex(c.sunGlow, THREE.LinearSRGBColorSpace);
  skyMat.uniforms.uSunDir.value.copy(dir);
  skyMat.uniforms.uNight.value = key === 'night' ? 1.0 : (key === 'dusk' ? 0.38 : 0.0);
  if (skyMat.uniforms.uCloud) skyMat.uniforms.uCloud.value = key === 'night' ? 0.24 : (key === 'dusk' ? 0.44 : 0.32);
  if (waterUniforms) waterUniforms.uNight.value = key === 'night' ? 1.0 : (key === 'dusk' ? 0.45 : 0.0);
  fog.color.setHex(c.fog);
  fog.density = $('chk-fog').checked ? c.fogDensity : 0;
  renderer.toneMappingExposure = c.exposure;

  // 建筑立面窗灯自发光：随时段线性调节（路灯 / 公园灯由路灯开关单独控制，不在此列）
  if (root) {
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.userData._baseEmissive === undefined) {
          m.userData._baseEmissive = m.emissiveIntensity ?? 1;
        }
        const nm = m.name || '';
        if (/路灯_|设施_灯头|设施_中心灯/.test(nm)) continue;
        if (m.emissiveMap || /立面|车辆_前大灯|车辆_尾灯|信号灯/.test(nm)) {
          m.emissiveIntensity = m.userData._baseEmissive * c.emissive;
        }
      }
    });
  }
  applyFarCityTime(key);
  LAMP.time = key;
  applyLampLevel();
  applyPostForTime(key);
  document.querySelectorAll('.time-btn').forEach(b => b.classList.toggle('active', b.dataset.time === key));
}

// ------------------------------ 超写实渲染管线（ULTRA） ------------------------------
const ULTRA = {
  on: true, ready: false, composer: null, renderPass: null, bloom: null, output: null, grade: null,
  pmrem: null, envScene: null, envSkyMat: null, envRT: null, envDirty: true,
  leafTex: null, roadRoughTex: null, roadNormalTex: null, envMats: [], envTex: null,
  onBtn: null, stateEl: null,
};

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.2 },
    uGrain: { value: 0.016 },
    uContrast: { value: 1.05 },
    uSat: { value: 1.07 },
    uGain: { value: 1.0 },
    uCA: { value: 0.0055 },
    uSharp: { value: 0.22 },
    uWB: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uShadowTint: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uHighlightTint: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uContrast, uSat, uCA, uSharp, uGain;
    uniform vec3 uWB, uShadowTint, uHighlightTint;
    varying vec2 vUv;
    float gHash(vec2 p) {
      p = fract(p * vec2(443.897, 441.423));
      p += dot(p, p.yx + 19.19);
      return fract((p.x + p.y) * p.x);
    }
    void main() {
      vec2 dc = vUv - 0.5;
      float r2 = dot(dc, dc);
      vec2 off = dc * r2 * uCA;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // 轻微 USM 锐化（摄影镜头感）
      if (uSharp > 0.001) {
        vec2 px = vec2(1.0 / 1600.0, 1.0 / 1000.0) * 1.6;
        vec3 blur = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb
                  + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb
                  + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb
                  + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
        col += (col - blur * 0.25) * uSharp;
      }
      col *= uWB * uGain;
      col = (col - 0.5) * uContrast + 0.5;
      float l = dot(clamp(col, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col += uShadowTint * (1.0 - smoothstep(0.0, 0.42, l)) * 0.06;
      col += uHighlightTint * smoothstep(0.55, 1.0, l) * 0.06;
      float v = smoothstep(0.86, 0.30, length(dc));
      col *= mix(1.0, v, uVignette);
      float gr = gHash(gl_FragCoord.xy + fract(uTime) * 137.0) - 0.5;
      col += gr * uGrain * (0.35 + 0.65 * (1.0 - l));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

// 各时段后期参数（bloom 阈值基于线性 HDR 亮度）
const POST_CFG = {
  day: { bloomStrength: 0.10, bloomRadius: 0.50, bloomTh: 1.38, gain: 1.0, vignette: 0.18, grain: 0.012, contrast: 1.13, sat: 1.15, wb: [1.02, 1.0, 0.975], shadow: [0.0, 0.004, 0.010], hi: [0.010, 0.005, 0.0] },
  dusk: { bloomStrength: 0.28, bloomRadius: 0.58, bloomTh: 1.02, gain: 1.0, vignette: 0.22, grain: 0.020, contrast: 1.06, sat: 1.09, wb: [1.02, 1.0, 0.972], shadow: [0.004, 0.0, 0.006], hi: [0.014, 0.006, 0.0] },
  night: { bloomStrength: 0.56, bloomRadius: 0.68, bloomTh: 0.54, gain: 1.26, vignette: 0.22, grain: 0.022, contrast: 1.07, sat: 1.08, wb: [0.972, 1.0, 1.04], shadow: [0.0, 0.004, 0.010], hi: [0.010, 0.005, 0.0] },
};

function mulberry32u(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function makeCanvasTex(size, draw, srgb) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// 程序化叶片 / 花带贴图：灰度调制的碎叶纹理，乘到材质基色上形成细碎明暗
function makeLeafTex() {
  return makeCanvasTex(512, (ctx, s) => {
    const rnd = mulberry32u(20261230);
    ctx.fillStyle = 'rgb(118,128,104)';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) {
      const g = 84 + rnd() * 74 | 0;
      const x = rnd() * s, y = rnd() * s, r = 36 + rnd() * 78;
      const gd = ctx.createRadialGradient(x, y, 0, x, y, r);
      gd.addColorStop(0, `rgba(${g + 22},${g + 30},${g + 12},0.42)`);
      gd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gd;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    for (let i = 0; i < 3200; i++) {
      const g = 96 + rnd() * 78 | 0;
      const a = 0.5 + rnd() * 0.45;
      ctx.fillStyle = `rgba(${g},${Math.min(255, g + 10)},${Math.max(0, g - 14)},${a})`;
      const x = rnd() * s, y = rnd() * s, w = 2.6 + rnd() * 7.5, h = 1.2 + rnd() * 3.0, rot = rnd() * Math.PI;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }, true);
}

// 沥青路面的粗糙度贴图：斑驳磨损（值越低越反光）+ 细砂砾噪点
function makeRoadRoughTex() {
  return makeCanvasTex(512, (ctx, s) => {
    const rnd = mulberry32u(77123);
    ctx.fillStyle = 'rgb(210,210,210)';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const g = 150 + rnd() * 105 | 0;
      const x = rnd() * s, y = rnd() * s, r = 22 + rnd() * 80;
      const gd = ctx.createRadialGradient(x, y, 0, x, y, r);
      gd.addColorStop(0, `rgba(${g},${g},${g},0.55)`);
      gd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gd;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    const img = ctx.getImageData(0, 0, s, s), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 46;
      d[i] = Math.max(40, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(40, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(40, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }, false);
}

// 由高度噪声生成切线空间法线贴图（细颗粒路面起伏）
function makeRoadNormalTex() {
  const S = 256;
  const rnd = mulberry32u(9917);
  const raw = new Float32Array(S * S);
  for (let i = 0; i < raw.length; i++) raw[i] = rnd();
  // 简单 3x3 平滑两遍，避免过锐
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      v += raw[((y + dy + S) % S) * S + ((x + dx + S) % S)];
    }
    h[y * S + x] = v / 9;
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S), d = img.data;
  const K = 3.2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
    const hy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
    let nx = -hx * K, ny = -hy * K, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    const i = (y * S + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function ensureUltraTextures() {
  if (ULTRA.leafTex) return;
  ULTRA.leafTex = makeLeafTex();
  ULTRA.roadRoughTex = makeRoadRoughTex();
  ULTRA.roadNormalTex = makeRoadNormalTex();
}

// 材质真实感增强：只调 PBR 参数与程序化细节贴图，不改几何与场景结构
function enhanceMaterials(rootObj) {
  ensureUltraTextures();
  const seen = new Set();
  rootObj.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m.uuid)) continue;
      seen.add(m.uuid);
      if (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) continue;
      const nm = m.name || '';
      // 环境反射只给有光泽的材质（玻璃幕墙 / 金属 / 车漆），避免全局 IBL 把地面和远景冲白
      let envK = 0;
      if (/幕墙|玻璃|采光顶|橱窗|中心水景池/.test(nm)) envK = 1.05;
      else if (/铝框|车漆|镀铬|轮毂|钢杆|深古铜|天线|桅杆/.test(nm)) envK = 1.25;
      else if ((m.metalness ?? 0) > 0.45 || (m.roughness ?? 1) < 0.42) envK = 1.0;
      if (envK > 0) {
        m.envMapIntensity = envK;
        ULTRA.envMats.push(m);
      }

      if (/^树叶_/.test(nm)) {
        m.map = ULTRA.leafTex;
        m.roughness = 0.72;
        m.needsUpdate = true;
      } else if (/^设施_花带_(?!砖沿)/.test(nm)) {
        m.roughness = 0.80;
      }
      if (/^路面_沥青/.test(nm)) {
        m.roughnessMap = ULTRA.roadRoughTex;
        m.normalMap = ULTRA.roadNormalTex;
        m.normalScale = new THREE.Vector2(0.35, 0.35);
        if (m.roughness !== undefined) m.roughness = 0.88;
        m.needsUpdate = true;
      } else if (/^路面_施工便道/.test(nm)) {
        m.roughnessMap = ULTRA.roadRoughTex;
        m.needsUpdate = true;
      }
      if (/^车漆_/.test(nm)) {
        m.roughness = Math.max(0.14, (m.roughness ?? 0.3) * 0.8);
        m.envMapIntensity = 1.35;
        m.needsUpdate = true;
      }
    }
  });
}

function initUltraPipeline() {
  if (!renderer) return;
  ensureUltraTextures();
  try {
    // 半浮点 HDR 目标 + 4×MSAA（保留抗锯齿），供后期链路使用
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    rt.texture.name = 'UltraScene';
    ULTRA.composer = new EffectComposer(renderer, rt);
    ULTRA.composer.setPixelRatio(renderer.getPixelRatio());
    ULTRA.composer.setSize(window.innerWidth, window.innerHeight);
    ULTRA.renderPass = new RenderPass(scene, activeCam);
    ULTRA.composer.addPass(ULTRA.renderPass);
    ULTRA.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.6, 0.9);
    ULTRA.composer.addPass(ULTRA.bloom);
    ULTRA.output = new OutputPass();
    ULTRA.composer.addPass(ULTRA.output);
    ULTRA.grade = new ShaderPass(GRADE_SHADER);
    ULTRA.composer.addPass(ULTRA.grade);
    ULTRA.ready = true;
    ULTRA.envDirty = true;
    applyPostForTime(currentTime);
  } catch (e) {
    console.warn('[ULTRA] 后期管线初始化失败，回退基础渲染', e);
    ULTRA.ready = false;
    ULTRA.composer = null;
  }
}

// 用当前天空生成 PMREM 环境贴图：给玻璃、金属、车漆提供真实环境反射与间接光
function buildEnvMap() {
  if (!ULTRA.ready || !renderer || !skyMat) return;
  try {
    if (!ULTRA.pmrem) ULTRA.pmrem = new THREE.PMREMGenerator(renderer);
    if (!ULTRA.envScene) {
      ULTRA.envScene = new THREE.Scene();
      const mat = skyMat.clone();
      mat.depthTest = true; mat.depthWrite = true;
      ULTRA.envSkyMat = mat;
      ULTRA.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 40, 20), mat));
    }
    const su = skyMat.uniforms, eu = ULTRA.envSkyMat.uniforms;
    for (const k of ['uTop', 'uHorizon', 'uSun', 'uSunDir']) {
      if (eu[k] && su[k] && eu[k].value && eu[k].value.copy) eu[k].value.copy(su[k].value);
    }
    for (const k of ['uNight', 'uCloud', 'uTime']) if (eu[k] && su[k]) eu[k].value = su[k].value;
    if (eu.uLinearOut) eu.uLinearOut.value = 1;
    const rt = ULTRA.pmrem.fromScene(ULTRA.envScene, 0.035, 1, 200);
    if (ULTRA.envRT) ULTRA.envRT.dispose();
    ULTRA.envRT = rt;
    ULTRA.envTex = rt.texture;
    for (const m of ULTRA.envMats) {
      if (m.envMap !== ULTRA.envTex) { m.envMap = ULTRA.envTex; m.needsUpdate = true; }
    }
  } catch (e) {
    console.warn('[ULTRA] 环境贴图生成失败', e);
  }
  ULTRA.envDirty = false;
}

function applyPostForTime(key) {
  const p = POST_CFG[key] || POST_CFG.day;
  if (ULTRA.bloom) {
    ULTRA.bloom.strength = p.bloomStrength;
    ULTRA.bloom.radius = p.bloomRadius;
    ULTRA.bloom.threshold = p.bloomTh;
  }
  if (ULTRA.grade) {
    const u = ULTRA.grade.uniforms;
    u.uVignette.value = p.vignette; u.uGrain.value = p.grain;
    u.uContrast.value = p.contrast; u.uSat.value = p.sat;
    u.uWB.value.set(p.wb[0], p.wb[1], p.wb[2]);
    u.uGain.value = p.gain ?? 1.0;
    u.uShadowTint.value.set(p.shadow[0], p.shadow[1], p.shadow[2]);
    u.uHighlightTint.value.set(p.hi[0], p.hi[1], p.hi[2]);
  }
  ULTRA.envDirty = true;
}

function setUltra(on, quiet) {
  ULTRA.on = !!on;
  if (skyMat && skyMat.uniforms.uLinearOut) skyMat.uniforms.uLinearOut.value = ULTRA.on ? 1 : 0;
  if (ULTRA.ready) ULTRA.envDirty = true;
  if (ULTRA.onBtn) {
    ULTRA.onBtn.classList.toggle('on', ULTRA.on);
    ULTRA.onBtn.setAttribute('aria-pressed', ULTRA.on ? 'true' : 'false');
  }
  if (ULTRA.stateEl) {
    ULTRA.stateEl.textContent = ULTRA.on ? '超写实开启' : '基础渲染';
    ULTRA.stateEl.classList.toggle('lit', ULTRA.on);
  }
  if (!quiet && typeof toast === 'function') {
    toast(ULTRA.on ? '超写实画质已开启' : '已切换为基础渲染（更省显卡）');
  }
}

// ------------------------------ 径向渐变贴图 --------------------------------
function makeRadialTexture(stops, size = 128) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------ 路灯照明系统 --------------------------------
// 从 GLB 中路灯灯头实例（路灯_共享网格_mesh_2，5736 盏）读取每盏灯的灯杆基点与灯臂朝向：
//   · 灯头位置 = 基点 + 灯臂 × 2.04 m，高度 9.43 m（与 Blender 建模一致）
//   · 出光方向：沿灯臂方向略向外下倾（15.6°），符合 LED 路灯配光
//   · 地面光斑中心 = 基点 + 灯臂 × 3.7 m（配光中心落点），半径约 10 m
// 四层表现：灯头自发光 → 地面暖色光斑（实例化贴花）→ 灯头光晕（Points）→ 近景 12 盏真实聚光灯
function initLampSystem() {
  let headMesh = null;
  for (const o of layerObjects.lamps || []) {
    if (o.isInstancedMesh && o.name === '路灯_共享网格_mesh_2') { headMesh = o; break; }
  }
  if (!headMesh) return;
  headMesh.updateWorldMatrix(true, false);
  const n = headMesh.count;
  const px = new Float32Array(n), py = new Float32Array(n);
  const hx = new Float32Array(n), hy = new Float32Array(n), hz = new Float32Array(n);
  const ax = new Float32Array(n), ay = new Float32Array(n);
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  const ARM = 2.04, HTOP = 9.43, POOL_OUT = 3.70;
  for (let i = 0; i < n; i++) {
    headMesh.getMatrixAt(i, m);
    m.premultiply(headMesh.matrixWorld);
    const e = m.elements;
    let ux = e[0], uy = e[1];
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul; uy /= ul;
    const bx = e[12], by = e[13], bz = e[14] || 0;
    ax[i] = ux; ay[i] = uy;
    hx[i] = bx + ux * ARM; hy[i] = by + uy * ARM; hz[i] = bz + HTOP;
    px[i] = bx + ux * POOL_OUT; py[i] = by + uy * POOL_OUT;
  }
  Object.assign(LAMP, { count: n, px, py, hx, hy, hz, ax, ay });

  // 灯头 / 公园灯头 / 中心灯柱 材质
  const seenMat = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mt of mats) {
      if (!mt || seenMat.has(mt.uuid)) continue;
      seenMat.add(mt.uuid);
      if (mt.name === '路灯_LED灯头') LAMP.headMat = mt;
      else if (mt.name === '设施_灯头' || mt.name === '设施_中心灯头') {
        if (!LAMP.parkMats) LAMP.parkMats = [];
        if (!LAMP.parkMats.includes(mt)) { LAMP.parkMat = mt; LAMP.parkMats.push(mt); }
      }
    }
  });
  if (LAMP.headMat) {
    LAMP.headMat.emissive.setHex(0xffd9a0);
    LAMP.headMat.userData._baseEmissive = LAMP.headMat.emissiveIntensity;
  }
  if (LAMP.parkMats) {
    for (const pm of LAMP.parkMats) {
      pm.emissive.setHex(0xffe0b0);
      pm.userData._baseEmissive = pm.emissiveIntensity;
    }
  }

  // ---- 地面光斑（实例化贴花，加色混合）----
  const poolTex = makeRadialTexture([
    [0.00, 'rgba(255,226,170,0.95)'],
    [0.22, 'rgba(255,206,138,0.62)'],
    [0.50, 'rgba(255,184,106,0.26)'],
    [0.78, 'rgba(255,170,90,0.07)'],
    [1.00, 'rgba(255,160,80,0.0)'],
  ], 128);
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  const pool = new THREE.InstancedMesh(poolGeo, poolMat, n);
  pool.name = '路灯_地面光斑';
  pool.renderOrder = 5;
  pool.frustumCulled = false;
  const dia = 21.5;
  for (let i = 0; i < n; i++) {
    m.makeScale(dia, dia, 1);
    m.setPosition(px[i], py[i], 0.30);
    pool.setMatrixAt(i, m);
  }
  pool.instanceMatrix.needsUpdate = true;
  pool.visible = false;
  scene.add(pool);
  LAMP.poolMesh = pool;
  LAMP.poolMat = poolMat;

  // ---- 灯头光晕（加色点精灵）----
  const glowTex = makeRadialTexture([
    [0.00, 'rgba(255,244,220,1.0)'],
    [0.18, 'rgba(255,224,168,0.72)'],
    [0.45, 'rgba(255,196,120,0.24)'],
    [1.00, 'rgba(255,170,90,0.0)'],
  ], 64);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = hx[i]; pos[i * 3 + 1] = hy[i]; pos[i * 3 + 2] = hz[i] - 0.12; }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const glowMat = new THREE.PointsMaterial({
    map: glowTex, color: 0xffd7a4, size: 10.5, sizeAttenuation: true, transparent: true,
    opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
  });
  const glow = new THREE.Points(gGeo, glowMat);
  glow.name = '路灯_灯头光晕';
  glow.frustumCulled = false;
  glow.visible = false;
  scene.add(glow);
  LAMP.glowPts = glow;
  LAMP.glowMat = glowMat;

  // ---- 近景真实聚光灯池（固定 12 盏，始终参与光照计算，只改强度避免着色器重编译）----
  for (let k = 0; k < LAMP.SPOT_K; k++) {
    const sl = new THREE.SpotLight(0xffcf96, 0, LAMP.SPOT_RANGE, LAMP.SPOT_ANGLE, 0.78, 1.5);
    sl.castShadow = false;
    sl.position.set(0, 0, 9.4);
    sl.target.position.set(0, 0, 0);
    scene.add(sl, sl.target);
    LAMP.spots.push(sl);
  }
  LAMP.pickT = -1e9;
}

function lampEffectiveLevel() {
  if (!LAMP.on) return 0;
  if (LAMP.time === 'night') return 1.0;
  if (LAMP.time === 'dusk') return 0.60;
  return 0.0;
}

function applyLampLevel() {
  const L = lampEffectiveLevel();
  LAMP.level = L;
  const on = L > 0.01;
  if (LAMP.headMat) LAMP.headMat.emissiveIntensity = 0.18 + L * 6.2;
  const pms = LAMP.parkMats || (LAMP.parkMat ? [LAMP.parkMat] : []);
  for (const pm of pms) pm.emissiveIntensity = 0.22 + L * 3.4;
  if (LAMP.poolMat) LAMP.poolMat.opacity = 0.92 * L;
  if (LAMP.glowMat) LAMP.glowMat.opacity = 0.95 * L;
  if (LAMP.poolMesh) LAMP.poolMesh.visible = on;
  if (LAMP.glowPts) LAMP.glowPts.visible = on;
  for (const sl of LAMP.spots) sl.intensity = on ? LAMP.SPOT_INT * L : 0;
  // 开关 UI 状态
  if (LAMP.onBtn) {
    LAMP.onBtn.classList.toggle('on', LAMP.on);
    LAMP.onBtn.classList.toggle('off', !LAMP.on);
    LAMP.onBtn.setAttribute('aria-pressed', LAMP.on ? 'true' : 'false');
  }
  if (LAMP.stateEl) {
    LAMP.stateEl.textContent = LAMP.on ? (on ? '已点亮' : '待夜间点亮') : '已关闭';
    LAMP.stateEl.classList.toggle('lit', on);
  }
  LAMP.pickT = -1e9;
  updateLampLights(performance.now(), true);
}

function setLampSwitch(v) {
  LAMP.on = !!v;
  applyLampLevel();
  toast(LAMP.on ? '路灯已开启' : '路灯已关闭');
  return LAMP.on;
}

const _lampSel = { d: [], i: [] };
function updateLampLights(now, force) {
  if (!LAMP.count) return;
  const L = LAMP.level;
  if (L <= 0.01) {
    if (force) for (const sl of LAMP.spots) sl.intensity = 0;
    return;
  }
  if (!force && now - LAMP.pickT < 320) return;
  LAMP.pickT = now;
  const cam = activeCam;
  let ax, ay;
  if (cam.isOrthographicCamera) {
    ax = controls.target.x; ay = controls.target.y;
  } else {
    cam.getWorldDirection(tmpV);
    const ahead = Math.min(60, cam.position.z * 0.35 + 12);
    ax = cam.position.x + tmpV.x * ahead;
    ay = cam.position.y + tmpV.y * ahead;
  }
  const K = LAMP.spots.length;
  const bestD = new Array(K).fill(1e12);
  const bestI = new Array(K).fill(-1);
  const R2 = 460 * 460;
  const px = LAMP.px, py = LAMP.py;
  for (let i = 0, n = LAMP.count; i < n; i++) {
    const dx = px[i] - ax, dy = py[i] - ay;
    const d2 = dx * dx + dy * dy;
    if (d2 > R2 || d2 >= bestD[K - 1]) continue;
    // 插入有序表
    let j = K - 1;
    while (j > 0 && bestD[j - 1] > d2) { bestD[j] = bestD[j - 1]; bestI[j] = bestI[j - 1]; j--; }
    bestD[j] = d2; bestI[j] = i;
  }
  for (let k = 0; k < K; k++) {
    const sl = LAMP.spots[k];
    const i = bestI[k];
    if (i < 0) { sl.intensity = 0; continue; }
    const d = Math.sqrt(bestD[k]);
    const fade = Math.max(0.25, Math.min(1.0, 1.08 - d / 460));
    sl.position.set(LAMP.hx[i], LAMP.hy[i], LAMP.hz[i] - 0.08);
    sl.target.position.set(LAMP.px[i], LAMP.py[i], 0);
    sl.target.updateMatrixWorld();
    sl.intensity = LAMP.SPOT_INT * L * fade;
  }
}

// ------------------------------ 远景城市延伸 --------------------------------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 生成远景楼立面贴图：白天灰墙暗窗 + 夜间亮窗自发光；顶部预留屋顶色带
function makeFarFacadeTex(rnd, floors, bays, wallCol, litProb) {
  const W = 256, H = 256, ROOF = 26;
  const cvM = document.createElement('canvas'); cvM.width = W; cvM.height = H;
  const cvE = document.createElement('canvas'); cvE.width = W; cvE.height = H;
  const g = cvM.getContext('2d'), ge = cvE.getContext('2d');
  g.fillStyle = wallCol; g.fillRect(0, 0, W, H);
  g.fillStyle = '#4a5058'; g.fillRect(0, 0, W, ROOF);            // 屋顶
  ge.fillStyle = '#000000'; ge.fillRect(0, 0, W, H);
  const fh = (H - ROOF) / floors, bw = W / bays;
  for (let r = 0; r < floors; r++) {
    const y0 = ROOF + r * fh;
    // 层间带（略暗的混凝土线）
    g.fillStyle = 'rgba(22,26,32,0.34)'; g.fillRect(0, y0, W, Math.max(1, fh * 0.14));
    for (let b = 0; b < bays; b++) {
      const x0 = b * bw, pad = bw * 0.19, padv = fh * 0.24;
      const w = bw - 2 * pad, h = fh - 2 * padv;
      const sh = 0.72 + rnd() * 0.5;
      g.fillStyle = `rgb(${Math.round(24 + 26 * sh)},${Math.round(34 + 34 * sh)},${Math.round(44 + 40 * sh)})`;
      g.fillRect(x0 + pad, y0 + padv, w, h);
      if (rnd() < 0.18) { g.fillStyle = 'rgba(170,186,200,0.16)'; g.fillRect(x0 + pad, y0 + padv, w, h * 0.32); }
      if (rnd() < litProb) {
        const warm = rnd() < 0.74, a = 0.42 + rnd() * 0.58;
        ge.fillStyle = warm
          ? `rgba(255,${Math.round(202 + rnd() * 28)},${Math.round(132 + rnd() * 34)},${a})`
          : `rgba(${Math.round(196 + rnd() * 34)},${Math.round(220 + rnd() * 24)},255,${a})`;
        ge.fillRect(x0 + pad, y0 + padv, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(cvM); map.colorSpace = THREE.SRGBColorSpace;
  const em = new THREE.CanvasTexture(cvE); em.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; }
  return { map, em, roofV: 1 - (ROOF * 0.5) / H };
}

// 单位远景楼体：底面 z=0、高 1，屋顶面 UV 重映射到贴图顶部屋顶色带
function makeFarBoxGeo(roofV) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  g.rotateX(Math.PI / 2);
  const uv = g.attributes.uv, idx = g.index;
  const grp = g.groups[2];                     // +Y 面 → 旋转后朝 +Z（屋顶）
  const seen = new Set();
  for (let k = grp.start; k < grp.start + grp.count; k++) {
    const vi = idx.getX(k);
    if (seen.has(vi)) continue;
    seen.add(vi);
    uv.setXY(vi, 0.5, roofV);
  }
  uv.needsUpdate = true;
  return g;
}

// 环形远山天际线（低模，仅作背景剪影）
function buildRidgeMesh(radius, baseH, ampH, seed) {
  const N = 200, pos = [], idx = [];
  const o1 = seed * 1.7, o2 = seed * 3.1, o3 = seed * 5.3;
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2;
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
    const h = baseH + ampH * (0.46 * Math.sin(a * 3 + o1) + 0.28 * Math.sin(a * 7 + o2) + 0.18 * Math.sin(a * 13 + o3) + 0.08 * Math.sin(a * 29 + o1));
    pos.push(x, y, -40, x, y, Math.max(baseH * 0.35, h));
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color: 0x9db2c6, fog: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

async function initFarCity() {
  let fc;
  try {
    const res = await fetch('./assets/far_city.json?v=20261230a');
    fc = await res.json();
  } catch (e) { console.warn('far_city.json 读取失败', e); return; }
  const group = new THREE.Group();
  group.name = '远景城市延伸';
  const rnd = mulberry32(20261229);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 1) 远景建筑（三档高度 → 三套楼层贴图）
  const buckets = [
    { key: 'low',  ref: 18, floors: 5,  bays: 6, wall: '#8b929a', lit: 0.20, tintLo: 0.80, tintHi: 1.06 },
    { key: 'mid',  ref: 40, floors: 11, bays: 8, wall: '#818892', lit: 0.24, tintLo: 0.78, tintHi: 1.02 },
    { key: 'tall', ref: 80, floors: 20, bays: 9, wall: '#6b7480', lit: 0.31, tintLo: 0.80, tintHi: 1.04 },
  ];
  let bcount = 0;
  for (const b of buckets) {
    const list = fc.buckets[b.key] || [];
    if (!list.length) continue;
    const tex = makeFarFacadeTex(rnd, b.floors, b.bays, b.wall, b.lit);
    const mat = new THREE.MeshLambertMaterial({
      map: tex.map, emissiveMap: tex.em, emissive: 0xffffff, emissiveIntensity: 0, color: 0xffffff,
    });
    mat.name = 'far_bld_' + b.key;
    const geo = makeFarBoxGeo(tex.roofV);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = '远景建筑_' + b.key;
    mesh.frustumCulled = false;
    for (let i = 0; i < list.length; i++) {
      const [x, y, w, d, h, yaw] = list[i];
      dummy.position.set(x, y, 0.0);
      dummy.rotation.set(0, 0, yaw);
      dummy.scale.set(w, d, h / b.ref);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const t = b.tintLo + rnd() * (b.tintHi - b.tintLo);
      const warm = rnd() < 0.35 ? 1.03 : 0.98;
      col.setRGB(t * warm, t, t * (warm > 1 ? 0.97 : 1.02));
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    FAR.bldMats.push(mat);
    bcount += list.length;
  }
  FAR.bldCount = bcount;

  // 2) 田野 / 绿地斑块
  if ((fc.patches || []).length) {
    const pal = [0x5c7a44, 0x68884e, 0x4a653c, 0x7c7650, 0x6a5f45];
    const pGeo = new THREE.CircleGeometry(1, 12);
    const pMat = new THREE.MeshLambertMaterial({ color: 0xd8d8d0 });
    pMat.name = 'far_patch';
    const pm = new THREE.InstancedMesh(pGeo, pMat, fc.patches.length);
    pm.name = '远景田野绿地';
    pm.frustumCulled = false;
    for (let i = 0; i < fc.patches.length; i++) {
      const [x, y, rx, ry, rot, ci] = fc.patches[i];
      dummy.position.set(x, y, 0.02);
      dummy.rotation.set(0, 0, rot);
      dummy.scale.set(rx, ry, 1);
      dummy.updateMatrix();
      pm.setMatrixAt(i, dummy.matrix);
      col.setHex(pal[ci % pal.length]);
      pm.setColorAt(i, col);
    }
    pm.instanceMatrix.needsUpdate = true;
    if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    group.add(pm);
    FAR.patchMat = pMat;
  }

  // 3) 远景路灯星带（夜间点亮）
  if ((fc.lamps || []).length) {
    const lp = new Float32Array(fc.lamps.length * 3);
    for (let i = 0; i < fc.lamps.length; i++) {
      lp[i * 3] = fc.lamps[i][0]; lp[i * 3 + 1] = fc.lamps[i][1]; lp[i * 3 + 2] = 7.0;
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    const halo = makeRadialTexture([
      [0.0, 'rgba(255,232,186,1.0)'], [0.22, 'rgba(255,206,140,0.55)'],
      [0.55, 'rgba(255,180,100,0.16)'], [1.0, 'rgba(255,170,90,0.0)'],
    ], 32);
    const lm = new THREE.PointsMaterial({
      map: halo, color: 0xffc480, size: 20, sizeAttenuation: true, transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
    });
    const lpts = new THREE.Points(lg, lm);
    lpts.name = '远景路灯';
    lpts.frustumCulled = false;
    lpts.visible = false;
    group.add(lpts);
    FAR.lampMat = lm;
    FAR.lampDots = lpts;
    FAR.lampCount = fc.lamps.length;
  }

  // 4) 环形远山天际线（近 / 远两层）
  const rNear = buildRidgeMesh(13500, 85, 290, 2.3);
  const rFar = buildRidgeMesh(20500, 240, 760, 5.9);
  rNear.mesh.name = '远山天际线_近'; rFar.mesh.name = '远山天际线_远';
  group.add(rNear.mesh, rFar.mesh);
  FAR.ridgeMats = [rFar.mat, rNear.mat];

  scene.add(group);
  FAR.group = group;
  FAR.ready = true;
  // 图层计数 + 纳入图层显隐
  const lay = LAYERS.find(l => l.key === 'outer');
  if (lay) lay.count = `${fmt(bcount)} 栋 · ${fmt(fc.lamps.length)} 灯`;
  if (layerObjects.outer) layerObjects.outer.push(group);
  if ($('layer-list').children.length) buildLayerUI();
  applyFarCityTime(currentTime);
  console.info(`[远景延伸] 建筑 ${bcount} 栋（low ${(fc.buckets.low || []).length}/mid ${(fc.buckets.mid || []).length}/tall ${(fc.buckets.tall || []).length}），路灯 ${fc.lamps.length}，斑块 ${(fc.patches || []).length}`);
}

function applyFarCityTime(key) {
  if (!FAR.ready) return;
  const c = TIME_CFG[key];
  const night = key === 'night' ? 1 : (key === 'dusk' ? 0.55 : 0);
  for (const m of FAR.bldMats) m.emissiveIntensity = night * 1.22;
  if (FAR.lampMat) {
    FAR.lampMat.opacity = night * 0.95;
    if (FAR.lampDots) FAR.lampDots.visible = night > 0.02;
  }
  if (FAR.ridgeMats.length >= 2) {
    FAR.ridgeMats[0].color.setHex(c.ridgeFar);
    FAR.ridgeMats[1].color.setHex(c.ridgeNear);
  }
}

// ------------------------------ 加载模型 ----------------------------------
async function loadMetaAndModel() {
  try {
    const r = await fetch('./assets/scene_meta.json?v=20261230a');
    sceneMeta = await r.json();
    updateKPI(sceneMeta.data_stats || {});
    updateChart(sceneMeta.data_stats || {});
  } catch (e) {
    console.warn('scene_meta.json 读取失败', e);
  }
  $('load-stage').textContent = '正在加载城市模型（67 MB）…';
  $('load-bar').style.width = '8%';

  const loader = new GLTFLoader();
  loader.load(
    './assets/zhengzhou_04jubu.glb?v=20261230a',
    (gltf) => {
      $('load-stage').textContent = '正在构建图层与建筑索引…';
      $('load-bar').style.width = '88%';
      root = gltf.scene;
      scene.add(root);

      layerObjects = Object.fromEntries(LAYERS.map(l => [l.key, []]));
      const buildingMap = new Map();
      const instSeen = new Set();
      const texSeen = new Set();
      const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      let instCount = 0;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const path = getPath(o);
        // 辅助分区标注（红框范围面片）仅供 Blender 视口参考，前端不显示
        if (path.includes('09_功能分区标注') || o.name.includes('功能分区_核心低空区_红框范围')) {
          o.visible = false;
          return;
        }
        let layer = 'other';
        for (const l of LAYERS) {
          if (l.match(o, path)) { layer = l.key; break; }
        }
        o.userData._layer = layer;
        layerObjects[layer]?.push(o);
        // 7 处核心区湖面替换为写实动态水面材质（石材护岸保持原材质）
        if (layer === 'water' && o.name.startsWith('水域_核心区_') && !o.name.includes('护岸') && waterMaterial) {
          o.material = waterMaterial;
        }

        // 最大各向异性过滤 + mipmap：抑制远景地表砖缝高频采样产生的摩尔纹/闪烁
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || texSeen.has(m.uuid)) continue;
          texSeen.add(m.uuid);
          for (const key of ['map', 'emissiveMap', 'roughnessMap', 'normalMap', 'bumpMap']) {
            const t = m[key];
            if (!t || t.userData._anisoDone) continue;
            t.anisotropy = maxAniso;
            t.generateMipmaps = true;
            t.minFilter = THREE.LinearMipmapLinearFilter;
            t.needsUpdate = true;
            t.userData._anisoDone = true;
          }
        }

        // 阴影：建筑、树木、车辆、路灯、设施、桥体投射；地面/绿地/道路接收
        const cast = ['buildings', 'trees', 'cars', 'lamps', 'markings', 'facilities'].includes(layer) || /高架桥/.test(path.join('/'));
        o.castShadow = cast;
        o.receiveShadow = ['roads', 'pads', 'greens', 'base', 'buildings', 'water', 'facilities'].includes(layer) || /高架桥/.test(path.join('/'));

        // 树木实例微调色差，避免整齐划一（同一物种的多个材质子网格只统计一次实例数）
        if (o.isInstancedMesh && layer === 'trees') {
          const instKey = o.parent ? o.parent.uuid : o.uuid;
          if (!instSeen.has(instKey)) { instSeen.add(instKey); instCount += o.count; }
          const col = new THREE.Color();
          for (let i = 0; i < o.count; i++) {
            const h = ((i * 2654435761) >>> 0) / 4294967295;
            const v = 0.86 + h * 0.28;
            col.setRGB(v, v * (0.96 + h * 0.06), v * 0.94);
            o.setColorAt(i, col);
          }
          if (o.instanceColor) o.instanceColor.needsUpdate = true;
        }

        // 建筑索引（一栋建筑可能有多个材质子网格，按 osm_id 归并）
        if (layer === 'buildings') {
          buildingMeshes.push(o);
          let node = o;
          while (node && node.userData && node.userData.osm_id === undefined) node = node.parent;
          const d = (node && node.userData) || o.userData || {};
          const key = d.osm_id != null ? String(d.osm_id) : (node ? node.uuid : o.uuid);
          let rec = buildingMap.get(key);
          if (!rec) {
            rec = {
              meshes: [o],
              box: new THREE.Box3(),
              name: d.name_zh || d.name || '未命名建筑',
              osm_id: d.osm_id ?? '',
              height: Number(d.height_m || 0),
              floors: d.floors ?? '',
              category: d.category || '',
              btype: d.building_type || '',
              facade: d.facade_style || '',
              roof: d.roof_type || '',
              source: d.height_source || '',
              area: Number(d.footprint_area_m2 || 0),
              lon: Number(d.geo_lon || 0),
              lat: Number(d.geo_lat || 0),
            };
            buildingMap.set(key, rec);
            BUILDINGS.push(rec);
          } else {
            rec.meshes.push(o);
          }
          o.userData._building = rec;
        }
      });
      BUILDINGS.sort((a, b) => b.height - a.height);
      BUILDINGS.forEach((b, i) => { b.index = i; for (const m of b.meshes) m.userData._bIdx = i; });
      mergeBuildingsByMaterial();
      enhanceMaterials(root);
      initLampSystem();
      window.__CITY__ = {
        scene, root, renderer, BUILDINGS, buildingMeshes, controls, camera: () => activeCam, goPreset, applyTime,
        setLampSwitch, LAMP, FAR, waterUniforms, skyMat, ULTRA, setUltra, buildEnvMap, applyPostForTime, POST_CFG,
      };
      window.__WATER_CHECK__ = {
        meshes: layerObjects.water.filter(o => o.material === waterMaterial).length,
        total: layerObjects.water.length,
        depthLoaded: !!(waterUniforms && waterUniforms.uDepthMap.value && waterUniforms.uDepthMap.value.image),
        night: waterUniforms ? waterUniforms.uNight.value : null,
      };
      applyTime(document.querySelector('.time-btn.active')?.dataset.time || 'day');
      buildLayerUI();
      console.info(`[城市系统] 加载完成：建筑 ${BUILDINGS.length}，树木实例 ${instCount}，建筑合并网格 ${buildingMeshes.length}`);
      $('load-stage').textContent = '加载完成，欢迎进入郑州 04-JuBu';
      $('load-bar').style.width = '100%';
      setTimeout(() => $('loading').classList.add('done'), 420);
      toast(`模型加载完成 · ${fmt(BUILDINGS.length)} 栋建筑 · ${fmt(instCount)} 棵乔木`);
      initTraffic();
      initFarCity();
    },
    (p) => {
      if (p.total) {
        const pct = 8 + Math.round(80 * p.loaded / p.total);
        $('load-bar').style.width = pct + '%';
        $('load-stage').textContent = `正在加载城市模型… ${(p.loaded / 1048576).toFixed(1)} / ${(p.total / 1048576).toFixed(1)} MB`;
      }
    },
    (err) => {
      console.error(err);
      $('load-stage').textContent = '模型加载失败：请通过本地 HTTP 服务打开（见 启动展示系统.bat）';
    }
  );
}

function getPath(obj) {
  const out = [];
  let o = obj;
  while (o && o !== scene) {
    if (o.name) out.push(o.name);
    o = o.parent;
  }
  return out;
}

/** 将全部建筑子网格按材质合并为少量大网格，保留 faceIndex→建筑 的映射用于点击查询 */
function mergeBuildingsByMaterial() {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  for (const o of buildingMeshes) {
    const b = BUILDINGS[o.userData._bIdx];
    if (b) b.box.union(new THREE.Box3().setFromObject(o));
    let g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    if (!g.index) {
      const idx = new Uint32Array(g.attributes.position.count);
      for (let i = 0; i < idx.length; i++) idx[i] = i;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], bids: [] });
    const bk = buckets.get(key);
    bk.geos.push(g);
    const nTri = g.index.count / 3;
    const bid = o.userData._bIdx ?? -1;
    for (let i = 0; i < nTri; i++) bk.bids.push(bid);
  }
  const merged = [];
  const group = new THREE.Group();
  group.name = '建筑_按材质合并层';
  group.userData._layer = 'buildings';
  for (const bk of buckets.values()) {
    const geo = mergeGeometries(bk.geos, false);
    bk.geos.forEach(g => g.dispose());
    if (!geo) continue;
    const m = new THREE.Mesh(geo, bk.mat);
    m.name = '建筑合并_' + (bk.mat.name || '材质');
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData._layer = 'buildings';
    group.add(m);
    merged.push(m);
    for (const bid of bk.bids) triToBuilding.push(bid);
  }
  // 移除原始建筑子网格，释放显存
  for (const o of buildingMeshes) {
    o.parent?.remove(o);
    o.geometry.dispose();
  }
  for (const b of BUILDINGS) b.meshes = [];
  root.add(group);
  buildingMeshes = merged;
  layerObjects.buildings = merged;
}

// ------------------------------ UI 构建 -----------------------------------
function buildStaticUI() {
  // 机位按钮 & 底部快捷条
  const cg = $('cam-grid'), chips = $('view-chips');
  PRESETS.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'cam-btn' + (p.key === DEFAULT_PRESET.key ? ' active' : '');
    b.dataset.key = p.key;
    b.innerHTML = `<div><span class="ci">${p.icon}</span><span class="ct">${p.name}</span></div><div class="cd">${p.desc}</div>`;
    b.onclick = () => goPreset(p.key);
    cg.appendChild(b);

    const c = document.createElement('button');
    c.className = 'chip' + (i === 0 ? ' active' : '');
    c.dataset.key = p.key;
    c.textContent = `${p.icon} ${p.name}`;
    c.onclick = () => goPreset(p.key);
    chips.appendChild(c);
  });
  // 重置视角
  const rst = document.createElement('button');
  rst.className = 'chip'; rst.textContent = '↺ 重置';
  rst.onclick = () => goPreset(DEFAULT_PRESET.key);
  chips.appendChild(rst);
}

function updateKPI(ds) {
  const items = [
    ['建筑单体', ds.buildings || 874, '栋', '#35d6f5'],
    ['道路总长', ((ds.road_total_length_m || 919859) / 1000).toFixed(1), 'km', '#8ec8f0'],
    ['绿地面积', ((ds.green_area_m2 || 21730654) / 1e6).toFixed(2), 'km²', '#49c97a'],
    ['乔木灌木', fmt(ds.tree_total || 23785), '棵', '#2d9e5b'],
    ['路灯设施', fmt(ds.lamps || 5736), '盏', '#ffe08a'],
    ['车辆', fmt(ds.cars || 820), '辆', '#e08a5a'],
  ];
  const g = $('kpi-grid');
  g.innerHTML = '';
  items.forEach(([k, v, u, c]) => {
    const d = document.createElement('div');
    d.className = 'kpi';
    d.innerHTML = `<div class="v" style="color:${c}">${v}<span class="u">${u}</span></div><div class="k">${k}</div>`;
    g.appendChild(d);
  });
}

function updateChart(ds) {
  const cats = ds.building_categories || { campus: 369, residential: 142, commercial: 73, lowrise: 36, tower: 32 };
  const labels = { campus: ['高校与中小学', '#35d6f5', '#1a86b8'], residential: ['住宅与公寓', '#f5c16c', '#d98a25'],
    commercial: ['商业与公建', '#79e0a8', '#2d9e5b'], lowrise: ['低层配套', '#b7a2dd', '#7b5eb3'], tower: ['高层商办', '#ff9f8a', '#d45a42'] };
  const total = Object.values(cats).reduce((a, b) => a + b, 0) || 1;
  const ch = $('cat-chart');
  ch.innerHTML = '';
  Object.entries(cats).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
    const [nm, c1, c2] = labels[k] || [k, '#35d6f5', '#1a86b8'];
    const row = document.createElement('div');
    row.className = 'chart-row';
    row.innerHTML = `<span class="cn">${nm}</span><div class="track"><div class="fill" style="width:${(v / total * 100).toFixed(1)}%;--c1:${c2};--c2:${c1}"></div></div><span class="cv">${v}</span>`;
    ch.appendChild(row);
  });
}

function buildLayerUI() {
  const wrap = $('layer-list');
  wrap.innerHTML = '';
  LAYERS.forEach(l => {
    const div = document.createElement('div');
    div.className = 'layer-item on';
    div.dataset.key = l.key;
    div.innerHTML = `<span class="swatch" style="background:${l.color};color:${l.color}"></span><span class="nm">${l.name}</span><span class="cnt">${l.count}</span><span class="toggle"></span>`;
    div.onclick = () => {
      const on = !div.classList.contains('on');
      div.classList.toggle('on', on);
      div.classList.toggle('off', !on);
      (layerObjects[l.key] || []).forEach(o => { o.visible = on; });
    };
    wrap.appendChild(div);
  });
}

function bindUI() {
  $('btn-theme').onclick = () => {
    const light = document.body.classList.toggle('theme-light');
    document.body.classList.toggle('theme-dark', !light);
    $('btn-theme').textContent = light ? '🌙 大屏模式' : '☀ 明亮模式';
  };
  $('btn-full').onclick = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  };
  $('btn-shot').onclick = () => {
    if (ULTRA.on && ULTRA.ready && ULTRA.composer) ULTRA.composer.render();
    else renderer.render(scene, activeCam);
    const a = document.createElement('a');
    a.href = renderer.domElement.toDataURL('image/png');
    a.download = `郑州04JuBu_${currentPreset}.png`;
    a.click();
    toast('已保存当前画面 PNG');
  };
  $('btn-cruise').onclick = () => setCruise(!controls.autoRotate);
  $('rng-cruise').oninput = (e) => { controls.autoRotateSpeed = parseFloat(e.target.value); };

  document.querySelectorAll('.time-btn').forEach(b => b.onclick = () => applyTime(b.dataset.time));
  // 路灯开关：控制路灯（及公园灯）亮灭，黄昏/夜间自动点亮，白天默认不亮
  LAMP.onBtn = $('btn-lamp');
  LAMP.stateEl = $('lamp-state');
  if (LAMP.onBtn) LAMP.onBtn.onclick = () => setLampSwitch(!LAMP.on);
  applyLampLevel();
  ULTRA.onBtn = $('btn-ultra');
  ULTRA.stateEl = $('ultra-state');
  if (ULTRA.onBtn) ULTRA.onBtn.onclick = () => setUltra(!ULTRA.on);
  setUltra(ULTRA.on, true);
  $('chk-grid').onchange = e => { gridHelper.visible = e.target.checked; };
  $('chk-fog').onchange = e => applyTime(document.querySelector('.time-btn.active')?.dataset.time || 'day');

  // 建筑检索
  const si = $('search-input'), sr = $('search-results');
  si.oninput = () => {
    const q = si.value.trim().toLowerCase();
    sr.innerHTML = '';
    if (!q) return;
    const found = BUILDINGS.filter(b =>
      (b.name && !['yes', 'building', 'no', 'true'].includes(b.name.toLowerCase()) && b.name.toLowerCase().includes(q)) ||
      String(b.osm_id).includes(q)
    ).slice(0, 12);
    if (!found.length) { sr.innerHTML = '<div class="empty-tip">未找到匹配建筑</div>'; return; }
    found.forEach(b => {
      const it = document.createElement('div');
      it.className = 'res-item';
      it.innerHTML = `<span class="rn">${escapeHtml(b.name)}</span><span class="rh">${b.height ? b.height.toFixed(1) + 'm' : '—'}</span>`;
      it.onclick = () => focusBuilding(b);
      sr.appendChild(it);
    });
  };
  si.onkeydown = e => { if (e.key === 'Escape') { si.value = ''; sr.innerHTML = ''; si.blur(); } };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setCruise(on) {
  controls.autoRotate = on;
  const b = $('btn-cruise');
  b.classList.toggle('active', on);
  b.textContent = on ? '⏸ 暂停环绕巡航' : '▶ 自动环绕巡航';
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ------------------------------ 相机与交互 --------------------------------
function goPreset(key) {
  const p = PRESETS.find(x => x.key === key);
  if (!p) return;
  currentPreset = key;
  setCruise(false);
  document.querySelectorAll('.cam-btn, .chip').forEach(b => b.classList.toggle('active', b.dataset.key === key));

  if (p.ortho) {
    activeCam = orthoCam;
    controls.object = orthoCam;
    orthoCam.position.set(...p.loc);
    controls.target.set(...p.target);
    orthoCam.lookAt(controls.target);
    flyAnim = null;
    controls.update();
    return;
  }
  if (activeCam !== perspCam) {
    activeCam = perspCam;
    controls.object = perspCam;
  }
  perspCam.fov = p.fov;
  perspCam.updateProjectionMatrix();
  flyAnim = {
    t0: performance.now(), dur: 1250,
    p0: perspCam.position.clone(), p1: new THREE.Vector3(...p.loc),
    t0v: controls.target.clone(), t1v: new THREE.Vector3(...p.target),
  };
}

function buildingBox(b) {
  return b.box ? b.box.clone() : new THREE.Box3();
}

function focusBuilding(b) {
  const box = buildingBox(b);
  const c = box.getCenter(new THREE.Vector3());
  const sz = box.getSize(new THREE.Vector3());
  const dist = Math.max(75, Math.max(sz.x, sz.y, sz.z) * 2.2, (b.height || 20) * 1.9);
  if (activeCam !== perspCam) { activeCam = perspCam; controls.object = perspCam; }
  perspCam.fov = 45; perspCam.updateProjectionMatrix();
  setCruise(false);
  flyAnim = {
    t0: performance.now(), dur: 1100,
    p0: perspCam.position.clone(),
    p1: new THREE.Vector3(c.x + dist * 0.72, c.y - dist * 0.72, c.z + dist * 0.55),
    t0v: controls.target.clone(), t1v: new THREE.Vector3(c.x, c.y, c.z),
  };
  selectBuilding(b);
}

function selectBuilding(obj) {
  if (selHelper) { scene.remove(selHelper); selHelper.geometry?.dispose?.(); selHelper.material?.dispose?.(); }
  const b = (obj && typeof obj.index === 'number' && obj.box) ? obj : (obj?.userData?._building || null);
  selected = b || null;
  if (!b) return;
  const box = buildingBox(b);
  selHelper = new THREE.Box3Helper(box, 0x35d6f5);
  selHelper.material.transparent = true;
  selHelper.material.opacity = 0.9;
  scene.add(selHelper);
  $('detail-tag').textContent = '已选中';
  const catMap = { campus: '高校与中小学', residential: '住宅与公寓', commercial: '商业与公共服务', tower: '高层与超高层商办', lowrise: '低层配套' };
  $('detail-body').innerHTML = `
    <div class="detail-title">${escapeHtml(b.name)}</div>
    <div class="detail-sub">OSM ID: ${escapeHtml(b.osm_id)} · ${catMap[b.category] || b.category || '建筑'}</div>
    <div class="dl">
      <div class="di"><div class="dk">建筑高度</div><div class="dv">${b.height ? b.height.toFixed(1) + ' m' : '—'}</div></div>
      <div class="di"><div class="dk">地上层数</div><div class="dv">${b.floors || '—'}</div></div>
      <div class="di"><div class="dk">基底面积</div><div class="dv">${b.area ? fmt(Math.round(b.area)) + ' m²' : '—'}</div></div>
      <div class="di"><div class="dk">屋顶形式</div><div class="dv">${escapeHtml(b.roof || '—')}</div></div>
      <div class="di full"><div class="dk">立面风格</div><div class="dv">${escapeHtml(b.facade || '—')}</div></div>
      <div class="di full"><div class="dk">高度来源</div><div class="dv">${escapeHtml(b.source || '—')}</div></div>
      <div class="di full"><div class="dk">WGS84 坐标</div><div class="dv mono">${b.lon ? b.lon.toFixed(6) + '°E, ' + b.lat.toFixed(6) + '°N' : '—'}</div></div>
    </div>
    <div class="detail-actions"><button class="btn primary sm" id="btn-focus-sel">⌖ 飞近查看</button><button class="btn sm" id="btn-clear-sel">✕ 取消选中</button></div>`;
  $('btn-focus-sel').onclick = () => focusBuilding(b);
  $('btn-clear-sel').onclick = clearSelection;
  $('float-label').hidden = false;
  $('float-label').innerHTML = `${escapeHtml(b.name)}<small>${b.height ? b.height.toFixed(1) + ' m' : '建筑'} · OSM ${escapeHtml(b.osm_id)}</small>`;
}

function clearSelection() {
  if (selHelper) { scene.remove(selHelper); selHelper.geometry?.dispose?.(); selHelper.material?.dispose?.(); selHelper = null; }
  selected = null;
  $('float-label').hidden = true;
  $('detail-tag').textContent = '点击建筑查询';
  $('detail-body').innerHTML = '<div class="empty-tip">在三维场景中<b>单击任意建筑</b>，查看其名称、高度、层数、立面风格与 WGS84 坐标</div>';
}

function setPointer(e) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
}
let downPos = null;
function onDown(e) { downPos = [e.clientX, e.clientY]; }
function onUp(e) {
  if (!downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 5) return;
  if (controls.autoRotate) setCruise(false);
  setPointer(e);
  raycaster.setFromCamera(pointer, activeCam);
  const hits = raycaster.intersectObjects(buildingMeshes, false);
  if (hits.length) {
    const bid = triToBuilding[hits[0].faceIndex];
    if (bid >= 0 && BUILDINGS[bid]) selectBuilding(BUILDINGS[bid]);
    else clearSelection();
  } else clearSelection();
}
function onMove(e) {
  setPointer(e);
  raycaster.setFromCamera(pointer, activeCam);
  const hit = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, hit)) {
    const lon = LON0 + hit.x / MX;
    const lat = LAT0 + hit.y / MY;
    $('mouse-geo').textContent = `${lon.toFixed(5)}°E, ${lat.toFixed(5)}°N (${Math.round(hit.x)}, ${Math.round(hit.y)} m)`;
  }
}

// ------------------------------ 每帧更新 ----------------------------------
function updateHUD() {
  const c = activeCam.position;
  $('cam-xyz').textContent = `${c.x.toFixed(0)}, ${c.y.toFixed(0)}, ${c.z.toFixed(0)} m`;
  // 指北针：相机前向投影到 XY，朝北时 N 在上方
  activeCam.getWorldDirection(tmpV);
  const ang = Math.atan2(tmpV.x, tmpV.y) * 180 / Math.PI;
  $('compass-ring').style.transform = `rotate(${-ang.toFixed(1)}deg)`;
  // 比例尺
  let mPerPx;
  if (activeCam.isOrthographicCamera) mPerPx = (activeCam.top - activeCam.bottom) / window.innerHeight;
  else mPerPx = 2 * c.distanceTo(controls.target) * Math.tan(THREE.MathUtils.degToRad(activeCam.fov / 2)) / window.innerHeight;
  const choices = [10, 20, 50, 100, 200, 500, 1000, 2000];
  let best = choices[0];
  for (const v of choices) if (v / mPerPx >= 48 && v / mPerPx <= 150) best = v;
  const px = Math.max(36, Math.min(160, best / mPerPx));
  $('scale-bar').style.width = px.toFixed(0) + 'px';
  $('scale-label').textContent = best >= 1000 ? (best / 1000) + ' km' : best + ' m';
  // 浮动标签
  if (selected) {
    const box = buildingBox(selected);
    const top = box.getCenter(new THREE.Vector3());
    top.z = box.max.z + 4;
    top.project(activeCam);
    const l = $('float-label');
    if (top.z > 1) { l.hidden = true; }
    else {
      l.hidden = false;
      l.style.left = ((top.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      l.style.top = ((-top.y * 0.5 + 0.5) * window.innerHeight) + 'px';
    }
  }
  fpsFrames++;
  const now = performance.now();
  if (now - fpsLast >= 700) {
    $('fps').textContent = Math.round(fpsFrames * 1000 / (now - fpsLast)) + ' FPS';
    $('draw-info').textContent = renderer.info.render.calls + ' draw calls';
    fpsFrames = 0; fpsLast = now;
  }
}

// ------------------------------ 车辆动态行驶 ------------------------------
// 路网来自 assets/traffic.json（可行驶道路在路口处打断后的路段图）。
// 820 辆车在 36 组实例网格（每辆 8 个材质子网格）中按初始位置共享同一车况状态，
// 逐帧沿路段推进；到路口按“直行优先”随机转入相邻路段，断头处原路掉头。
const TRAFFIC = { ready: false, roads: [], links: [], cars: [], insts: [], meshes: [] };
const _trM = new THREE.Matrix4(), _trP = new THREE.Vector3();
const _trQ = new THREE.Quaternion(), _trQ2 = new THREE.Quaternion(), _trS = new THREE.Vector3();
const _ZAXIS = new THREE.Vector3(0, 0, 1);

async function initTraffic() {
  try {
    const res = await fetch('./assets/traffic.json?v=20261230a');
    const tj = await res.json();
    setupTraffic(tj);
  } catch (e) {
    console.warn('traffic.json 读取失败', e);
  }
}

function nearestRoad(x, y, roads) {
  let best = null;
  for (let ri = 0; ri < roads.length; ri++) {
    const r = roads[ri], bb = r._bb;
    if (best) {
      const dx = x < bb[0] ? bb[0] - x : (x > bb[2] ? x - bb[2] : 0);
      const dy = y < bb[1] ? bb[1] - y : (y > bb[3] ? y - bb[3] : 0);
      if (dx * dx + dy * dy >= best.d2) continue;
    }
    const p = r.p, cum = r._cum;
    for (let k = 1; k < p.length; k++) {
      const ax = p[k - 1][0], ay = p[k - 1][1];
      const ex = p[k][0] - ax, ey = p[k][1] - ay;
      const ll = ex * ex + ey * ey;
      let t = ll > 1e-9 ? ((x - ax) * ex + (y - ay) * ey) / ll : 0;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      const px = ax + ex * t, py = ay + ey * t;
      const d2 = (x - px) * (x - px) + (y - py) * (y - py);
      if (!best || d2 < best.d2) {
        const len = Math.sqrt(ll) || 1e-6;
        const tx = ex / len, ty = ey / len;
        best = { ri, s: cum[k - 1] + len * t, tx, ty, lat: (x - px) * ty - (y - py) * tx, d2 };
      }
    }
  }
  return best;
}

function makeCarState(x, y, q, scl, roads, seed) {
  const hit = nearestRoad(x, y, roads);
  const r = roads[hit.ri];
  const f = new THREE.Vector3(1, 0, 0).applyQuaternion(q);   // 模型局部 +X = 车头
  const yaw0 = Math.atan2(f.y, f.x);
  let dir = (f.x * hit.tx + f.y * hit.ty) >= 0 ? 1 : -1;
  if (r.o === 1) dir = 1;                                     // 单行道只走正向
  const off = hit.lat * dir;                                  // 行进方向右侧车道偏移，保持初始车道
  const h = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const vf = 0.82 + (h - Math.floor(h)) * 0.36;               // 每车 0.82–1.18 倍速度
  return {
    road: hit.ri, s: Math.min(hit.s, r.L), dir, off, vf,
    yaw: yaw0, yaw0, q0: q.clone(), scl: scl.clone(),
    x, y, z: 0, m: new THREE.Matrix4(),
  };
}

function setupTraffic(tj) {
  const roads = tj.r;
  for (const r of roads) {
    const cum = [0];
    let acc = 0;
    const p0 = r.p[0];
    let x0 = p0[0], y0 = p0[1], x1 = p0[0], y1 = p0[1];
    for (let k = 1; k < r.p.length; k++) {
      acc += Math.hypot(r.p[k][0] - r.p[k - 1][0], r.p[k][1] - r.p[k - 1][1]);
      cum.push(acc);
      if (r.p[k][0] < x0) x0 = r.p[k][0]; if (r.p[k][0] > x1) x1 = r.p[k][0];
      if (r.p[k][1] < y0) y0 = r.p[k][1]; if (r.p[k][1] > y1) y1 = r.p[k][1];
    }
    r._cum = cum; r.L = acc; r._bb = [x0, y0, x1, y1];
  }
  const links = Array.from({ length: tj.meta.nodes }, () => []);
  roads.forEach((r, i) => { links[r.a].push([i, 0]); links[r.b].push([i, 1]); });

  root.updateMatrixWorld(true);
  const cars = [], insts = [], meshes = [], byKey = new Map();
  for (const o of layerObjects.cars || []) {
    if (!o.isInstancedMesh) continue;
    o.frustumCulled = false;
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
    meshes.push({ mesh: o, inv });
    const mi = meshes.length - 1;
    const n = o.count;
    for (let i = 0; i < n; i++) {
      o.getMatrixAt(i, _trM);
      _trM.premultiply(o.matrixWorld);
      _trM.decompose(_trP, _trQ, _trS);
      const key = Math.round(_trP.x * 10) + ',' + Math.round(_trP.y * 10);   // 同一辆车 8 个材质子网格共享状态
      let st = byKey.get(key);
      if (!st) {
        st = makeCarState(_trP.x, _trP.y, _trQ, _trS, roads, cars.length);
        st.z = _trP.z;
        byKey.set(key, st);
        cars.push(st);
      }
      insts.push({ mi, ii: i, st });
    }
  }
  Object.assign(TRAFFIC, { ready: true, roads, links, cars, insts, meshes });
  window.__TRAFFIC__ = TRAFFIC;
  console.info(`[车流] 路段 ${roads.length} 节点 ${tj.meta.nodes} 车辆 ${cars.length} 实例映射 ${insts.length}`);
}

function endTangent(r, dir) {
  const p = r.p;
  let ex, ey;
  if (dir > 0) { ex = p[p.length - 1][0] - p[p.length - 2][0]; ey = p[p.length - 1][1] - p[p.length - 2][1]; }
  else { ex = p[0][0] - p[1][0]; ey = p[0][1] - p[1][1]; }
  const l = Math.hypot(ex, ey) || 1;
  return [ex / l, ey / l];
}

function pickNext(rIdx, node, dir) {
  const roads = TRAFFIC.roads, links = TRAFFIC.links;
  const cur = roads[rIdx];
  const [tx, ty] = endTangent(cur, dir);
  const cand = [];
  for (const [si, end] of links[node]) {
    if (si === rIdx) continue;
    const r = roads[si];
    let ndir;
    if (r.o === 1) { if (end !== 0) continue; ndir = 1; }
    else ndir = end === 0 ? 1 : -1;
    const [nx, ny] = endTangent(r, ndir);
    const cos = tx * nx + ty * ny + Math.random() * 0.35;   // 直行优先，带一点随机分流
    cand.push({ si, ndir, cos });
  }
  if (!cand.length) return { ri: rIdx, s: dir > 0 ? cur.L : 0, dir: -dir };   // 断头：原路掉头
  cand.sort((a, b) => b.cos - a.cos);
  const pick = Math.random() < 0.72 ? cand[0] : cand[(Math.random() * cand.length) | 0];
  const r = roads[pick.si];
  return { ri: pick.si, s: pick.ndir > 0 ? 0 : r.L, dir: pick.ndir };
}

function updateTraffic(dt) {
  if (!TRAFFIC.ready) return;
  const carsLayer = layerObjects.cars || [];
  if (carsLayer.length && !carsLayer[0].visible) return;   // 车辆图层关闭时暂停
  dt = Math.min(dt, 0.05);
  const roads = TRAFFIC.roads;

  for (const c of TRAFFIC.cars) {
    let r = roads[c.road];
    let s = c.s + c.dir * r.v * c.vf * dt;
    if (s >= r.L) {
      const nx = pickNext(c.road, r.b, c.dir);
      c.road = nx.ri; c.dir = nx.dir; s = nx.s;
    } else if (s < 0) {
      const nx = pickNext(c.road, r.a, c.dir);
      c.road = nx.ri; c.dir = nx.dir; s = nx.s;
    }
    r = roads[c.road];
    c.s = s < 0 ? 0 : (s > r.L ? r.L : s);

    const cum = r._cum, p = r.p;
    let k = 1;
    while (k < cum.length - 1 && cum[k] < c.s) k++;
    const segLen = (cum[k] - cum[k - 1]) || 1;
    const t = Math.max(0, Math.min(1, (c.s - cum[k - 1]) / segLen));
    const ax = p[k - 1][0], ay = p[k - 1][1], az = p[k - 1][2];
    const ex = p[k][0] - ax, ey = p[k][1] - ay, ez = p[k][2] - az;
    const ttx = ex / segLen, tty = ey / segLen;
    const rx = tty * c.dir, ry = -ttx * c.dir;              // 行进方向右侧法线
    c.x = ax + ex * t + rx * c.off;
    c.y = ay + ey * t + ry * c.off;
    c.z = az + ez * t + 0.005;
    const yawT = Math.atan2(tty * c.dir, ttx * c.dir);
    let dy = yawT - c.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.yaw += dy * Math.min(1, dt * 9);                      // 转向平滑

    // 每车只合成一次世界矩阵（朝向 = 初始朝向绕 Z 转到当前世界角）
    _trQ.setFromAxisAngle(_ZAXIS, c.yaw - c.yaw0);
    _trQ2.copy(c.q0).premultiply(_trQ);
    _trP.set(c.x, c.y, c.z);
    c.m.compose(_trP, _trQ2, c.scl);
  }

  // 写回实例矩阵（同一车况同时驱动其全部材质子网格）
  for (const inst of TRAFFIC.insts) {
    const c = inst.st, m = TRAFFIC.meshes[inst.mi];
    m.mesh.setMatrixAt(inst.ii, _trM.multiplyMatrices(m.inv, c.m));
  }
  for (const m of TRAFFIC.meshes) m.mesh.instanceMatrix.needsUpdate = true;
}

let _lastFrameT = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const _now = performance.now();
  const _dt = (_now - _lastFrameT) / 1000;
  _lastFrameT = _now;
  if (flyAnim) {
    const k = Math.min(1, (performance.now() - flyAnim.t0) / flyAnim.dur);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    perspCam.position.lerpVectors(flyAnim.p0, flyAnim.p1, e);
    controls.target.lerpVectors(flyAnim.t0v, flyAnim.t1v, e);
    if (k >= 1) flyAnim = null;
  }
  if (waterUniforms) waterUniforms.uTime.value = _now * 0.001;
  if (skyMat && skyMat.uniforms.uTime) skyMat.uniforms.uTime.value = _now * 0.001;
  if (ULTRA.grade) ULTRA.grade.uniforms.uTime.value = _now * 0.001;
  if (ULTRA.envDirty && ULTRA.ready) buildEnvMap();
  updateTraffic(_dt);
  updateLampLights(_now, false);
  controls.update();
  if (ULTRA.on && ULTRA.ready && ULTRA.composer) ULTRA.composer.render();
  else renderer.render(scene, activeCam);
  updateHUD();
}

init();
