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
  { key: 'ref_close',     name: '建筑写实近景',   icon: '✦', desc: '湖心岛中心广场 · 幕墙塔楼群', loc: [-460, 140, 340], target: [30, 470, 55], fov: 38 },
  { key: 'hero',          name: '鸟瞰主视角',     icon: '◈', desc: '西南高空 · 湖面前景与核心塔楼', loc: [-1150, -1050, 580], target: [30, 450, 40], fov: 43 },
  { key: 'overview',      name: '全域规划鸟瞰',   icon: '▣', desc: '南向高空 · 环湖与路网总览', loc: [0, -3300, 3200], target: [30, 450, 0], fov: 42 },
  { key: 'cbd',           name: '龙子湖全景 · 湖心岛', icon: '▤', desc: '西北高空俯瞰 · 中心广场与环湖', loc: [-780, 1420, 480], target: [20, 460, 40], fov: 42 },
  { key: 'street_pingan', name: '街景 · 平安大道', icon: '⌖', desc: '1.78 m 人视向西 · 林荫大道与塔楼', loc: [680, 448, 1.78], target: [260, 445, 20], fov: 34 },
  { key: 'street_mingli', name: '街景 · 明理路',   icon: '⌖', desc: '1.78 m 人视向北 · 双塔夹道', loc: [484.6, -110, 1.78], target: [492, 720, 55], fov: 37 },
  { key: 'topdown',       name: '龙子湖正射俯视', icon: '⊞', desc: '正交 3200 m 幅面 · 龙子湖居中', loc: [0, 380, 4200], target: [0, 380, 0], ortho: true },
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
  const depthTex = new THREE.TextureLoader().load('./assets/water_depth.png?v=20261230e');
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
  if (typeof CITYD !== 'undefined' && CITYD.ready) CITYD.setTime(key);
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

// ============================================================================
// 写实模型升级（REAL MODULE，2026-12-30）：不改 GLB 结构与建筑/道路/设施数据，
// 在加载时把"卡通感"最强的三处——树木、纯色材质（花带/中心铺装/绿道）、
// 地面与立面材质——替换为写实几何、写实 PBR 贴图与法线，并升级远景城市贴图。
// ============================================================================
const REALM = { ready: false, trees: 0, cards: 0, tex: 0, mats: 0, version: '20261230e' };

const REAL_GROUND = {
  '地表_城市基底':     { tex: 'g_base',    rough: 0.96 },
  '绿地_公园草坪':     { tex: 'g_lawn',    rough: 0.93, nrm: 0.40 },
  '绿地_游园花草地':   { tex: 'g_meadow',  rough: 0.94, nrm: 0.42 },
  '绿地_林地野草':     { tex: 'g_forest',  rough: 0.95, nrm: 0.48 },
  '绿地_灌丛地被':     { tex: 'g_shrub',   rough: 0.95, nrm: 0.52 },
  '绿地_城市草地':     { tex: 'g_urban',   rough: 0.94, nrm: 0.40 },
  '铺装_人行道':       { tex: 'p_sidewalk', rough: 0.86, nrm: 0.34 },
  '铺装_步行道':       { tex: 'p_walk',    rough: 0.86, nrm: 0.34 },
  '铺装_住区庭院':     { tex: 'p_res',     rough: 0.84, nrm: 0.30 },
  '铺装_商业办公广场': { tex: 'p_office',  rough: 0.76, nrm: 0.30 },
  '铺装_校园广场':     { tex: 'p_campus',  rough: 0.84, nrm: 0.30 },
  '铺装_配套硬地':     { tex: 'p_aux',     rough: 0.86, nrm: 0.30 },
  '屋面_深色沥青卷材': { tex: 'r_gravel',  rough: 0.92 },
  '屋面_混凝土防水层': { tex: 'r_concrete', rough: 0.90 },
  '屋面_裙房露台铺装': { tex: 'r_terrace', rough: 0.86 },
  '屋面_陶土瓦':       { tex: 'r_tile',    rough: 0.82 },
};

const REAL_FACADE = {
  '立面_幕墙_深灰青玻璃+银灰竖鳍':   ['cw_teal', 1.0],
  '立面_幕墙_深古铜镀膜玻璃':       ['cw_bronze', 0.95],
  '立面_幕墙_暖灰石材立柱+竖向条窗': ['cw_stone', 0.85],
  '立面_幕墙_暖米灰石材+深框窗':     ['cw_cream', 0.80],
  '立面_幕墙_红棕陶板+商业橱窗':     ['cw_podium', 0.85],
  '立面_校园_红砖白线':             ['facade_campus_red', 0.72],
  '立面_校园_现代灰':               ['facade_campus_gray', 0.72],
  '立面_校园_白色石材':             ['facade_campus_white', 0.72],
  '立面_住宅_暖米色':               ['facade_res_cream', 0.66],
  '立面_住宅_陶土红':               ['facade_res_terracotta', 0.66],
  '立面_住宅_现代灰':               ['facade_res_gray', 0.66],
  '立面_石材办公_米灰':             ['facade_office_stone', 0.78],
  '立面_商业裙房_橱窗招牌':         ['facade_podium', 0.72],
};

// 各树种的树冠 / 树干参数（与 GLB 中原始包围盒一致的局部坐标，Z 向上，单位 m）
const TREE_SPECS = {
  platanus: { cb: 5.10, ct: 10.84, R: 4.10, tTop: 7.5, tR: 0.27, cards: 46, cs: [2.05, 3.05], shape: 'broad',  seed: 1101 },
  sophora:  { cb: 3.60, ct: 8.07,  R: 3.10, tTop: 5.5, tR: 0.23, cards: 42, cs: [1.70, 2.45], shape: 'broad',  seed: 2202 },
  ginkgo:   { cb: 2.95, ct: 10.38, R: 1.55, tTop: 7.8, tR: 0.17, cards: 42, cs: [1.30, 1.90], shape: 'column', seed: 3303 },
  pine:     { cb: 2.00, ct: 9.25,  R: 1.95, tTop: 8.6, tR: 0.20, cards: 54, cs: [1.45, 2.15], shape: 'conifer',seed: 4404 },
  camphor:  { cb: 5.85, ct: 12.71, R: 5.15, tTop: 8.4, tR: 0.36, cards: 56, cs: [2.45, 3.45], shape: 'broad',  seed: 5505 },
  cherry:   { cb: 2.45, ct: 5.88,  R: 2.35, tTop: 3.9, tR: 0.14, cards: 34, cs: [1.35, 1.95], shape: 'broad',  seed: 6606 },
  shrub:    { cb: 0.10, ct: 2.03,  R: 1.42, tTop: 0.0, tR: 0.00, cards: 20, cs: [0.90, 1.40], shape: 'shrub',  seed: 7707 },
};

const LEAF_PAL = {
  platanus: { dark: [40, 62, 30],  base: [80, 108, 54],  light: [122, 146, 80], twig: [86, 70, 50] },
  sophora:  { dark: [38, 60, 30],  base: [74, 102, 52],  light: [114, 138, 74], twig: [82, 68, 48] },
  ginkgo:   { dark: [72, 82, 32],  base: [126, 132, 54], light: [172, 166, 76], twig: [90, 74, 48] },
  pine:     { dark: [24, 44, 36],  base: [46, 74, 60],   light: [92, 116, 94],  twig: [74, 58, 42] },
  camphor:  { dark: [36, 56, 30],  base: [66, 94, 48],   light: [108, 130, 70], twig: [78, 64, 46] },
  cherry:   { dark: [56, 68, 38],  base: [94, 112, 62],  light: [140, 150, 86], twig: [82, 66, 48] },
  shrub:    { dark: [32, 52, 30],  base: [62, 88, 46],   light: [100, 120, 64], twig: [72, 60, 44] },
};

// 写实叶片簇贴图（512²，RGBA）：每张是一段带叶小枝，贴到随机朝向的叶簇面片上
function makeLeafClusterTex(kind) {
  const P = LEAF_PAL[kind] || LEAF_PAL.platanus;
  const t = makeCanvasTex(512, (ctx, s) => {
    const rnd = mulberry32u(7919 + kind.length * 977 + kind.charCodeAt(0) * 31 + kind.charCodeAt(1) * 7);
    ctx.clearRect(0, 0, s, s);
    ctx.lineCap = 'round';
    const cx = s * 0.5, cy = s * 0.56;
    const C = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
    const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const leaf = (x, y, len, wid, ang, col, a) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = C(col, a);
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.36, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.36, wid, 0, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = C(mixc(col, [230, 240, 200], 0.30), a * 0.30);
      ctx.lineWidth = Math.max(0.7, len * 0.030);
      ctx.beginPath(); ctx.moveTo(len * 0.06, 0); ctx.lineTo(len * 0.94, 0); ctx.stroke();
      ctx.restore();
    };
    const twigLine = (pts, w) => {
      ctx.strokeStyle = C(P.twig, 0.88);
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    };
    const growTwig = (x0, y0, a0, len, segs, wob) => {
      const pts = [[x0, y0]];
      let x = x0, y = y0, a = a0;
      for (let i = 0; i < segs; i++) {
        a += (rnd() - 0.5) * wob;
        x += Math.cos(a) * len / segs; y += Math.sin(a) * len / segs;
        pts.push([x, y]);
      }
      return { pts, a };
    };

    if (kind === 'pine') {
      // 雪松：羽状针叶小枝（深蓝绿），先画木质小枝，再叠密集短针
      const NT = 7;
      for (let t = 0; t < NT; t++) {
        const a0 = -Math.PI / 2 + (t / (NT - 1) - 0.5) * 2.5 + (rnd() - 0.5) * 0.3;
        const g = growTwig(cx, cy, a0, 175 + rnd() * 55, 5, 0.26);
        twigLine(g.pts, 3.0);
        // 针叶：沿小枝两侧密排
        for (let i = 1; i < g.pts.length; i++) {
          const [px, py] = g.pts[i], [qx, qy] = g.pts[i - 1];
          const ta = Math.atan2(py - qy, px - qx);
          for (let k = 0; k < 7; k++) {
            const f = k / 7;
            const bx = qx + (px - qx) * f, by = qy + (py - qy) * f;
            for (const sd of [-1, 1]) {
              const na = ta + sd * (0.62 + rnd() * 0.45);
              const nl = 17 + rnd() * 15;
              const col = sd > 0 ? mixc(P.base, P.light, rnd() * 0.75) : mixc(P.dark, P.base, rnd() * 0.9);
              ctx.strokeStyle = C(col, 0.92);
              ctx.lineWidth = 2.5 + rnd() * 1.4;
              ctx.beginPath(); ctx.moveTo(bx, by);
              ctx.lineTo(bx + Math.cos(na) * nl, by + Math.sin(na) * nl);
              ctx.stroke();
            }
          }
        }
        // 枝梢小簇
        const [ex, ey] = g.pts[g.pts.length - 1];
        for (let k = 0; k < 14; k++) {
          const na = rnd() * 6.2832, nl = 13 + rnd() * 16;
          ctx.strokeStyle = C(mixc(P.base, P.light, rnd()), 0.92);
          ctx.lineWidth = 2.4 + rnd() * 1.2;
          ctx.beginPath(); ctx.moveTo(ex + (rnd() - 0.5) * 22, ey + (rnd() - 0.5) * 22);
          ctx.lineTo(ex + (rnd() - 0.5) * 22 + Math.cos(na) * nl, ey + (rnd() - 0.5) * 22 + Math.sin(na) * nl);
          ctx.stroke();
        }
      }
      return;
    }

    if (kind === 'ginkgo') {
      // 银杏：短枝 + 扇形叶（先端浅裂）
      const fan = (x, y, len, ang, col, a) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.fillStyle = C(col, a);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.arc(0, 0, len, -0.62, -0.04); ctx.lineTo(0, 0);
        ctx.arc(0, 0, len * 0.96, 0.04, 0.62); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = C(mixc(col, [240, 240, 190], 0.28), a * 0.35);
        ctx.lineWidth = Math.max(0.7, len * 0.03);
        for (const da of [-0.36, -0.12, 0.12, 0.36]) {
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(da) * len * 0.92, Math.sin(da) * len * 0.92); ctx.stroke();
        }
        ctx.strokeStyle = C(P.twig, a * 0.9); ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-len * 0.22, len * 0.08); ctx.stroke();
        ctx.restore();
      };
      const NT = 9;
      for (let t = 0; t < NT; t++) {
        const a0 = -Math.PI / 2 + (t / (NT - 1) - 0.5) * 2.7 + (rnd() - 0.5) * 0.35;
        const g = growTwig(cx + (rnd() - 0.5) * 30, cy + (rnd() - 0.5) * 26, a0, 100 + rnd() * 70, 4, 0.30);
        twigLine(g.pts, 3.4);
        for (let i = 1; i < g.pts.length; i++) {
          const [px, py] = g.pts[i], [qx, qy] = g.pts[i - 1];
          const ta = Math.atan2(py - qy, px - qx);
          for (let k = 0; k < 2; k++) {
            const f = 0.2 + k * 0.5 + rnd() * 0.3;
            const bx = qx + (px - qx) * f, by = qy + (py - qy) * f;
            for (const sd of [-1, 1]) {
              const la = ta + sd * (0.55 + rnd() * 0.6);
              const ll = 40 + rnd() * 26;
              const back = rnd() < 0.4;
              const col = back ? mixc(P.dark, P.base, rnd() * 0.6) : mixc(P.base, P.light, rnd() * rnd());
              fan(bx, by, ll, la, col, 0.93);
            }
          }
        }
      }
      return;
    }

    // 阔叶类（悬铃木 / 国槐 / 香樟 / 樱花 / 灌木）
    const specs = {
      platanus: { nt: 7, tlen: [150, 215], llen: [50, 74], lwid: 0.36, per: 3 },
      sophora:  { nt: 7, tlen: [140, 200], llen: [38, 56], lwid: 0.34, per: 3 },
      camphor:  { nt: 7, tlen: [145, 205], llen: [42, 62], lwid: 0.34, per: 3 },
      cherry:   { nt: 6, tlen: [130, 185], llen: [34, 52], lwid: 0.38, per: 3 },
      shrub:    { nt: 8, tlen: [95, 150],  llen: [26, 40], lwid: 0.40, per: 3 },
    }[kind] || { nt: 7, tlen: [140, 200], llen: [44, 68], lwid: 0.34, per: 3 };
    // 先画一层较暗的后层叶（增加体积感）
    for (let t = 0; t < specs.nt; t++) {
      const a0 = -Math.PI / 2 + (t / (specs.nt - 1) - 0.5) * (kind === 'shrub' ? 3.5 : 2.35) + (rnd() - 0.5) * 0.38;
      const g = growTwig(cx + (rnd() - 0.5) * 26, cy + (rnd() - 0.5) * 20, a0, specs.tlen[0] + rnd() * (specs.tlen[1] - specs.tlen[0]), 5, 0.32);
      twigLine(g.pts, kind === 'shrub' ? 3.0 : 3.8);
      for (let i = 1; i < g.pts.length; i++) {
        const [px, py] = g.pts[i], [qx, qy] = g.pts[i - 1];
        const ta = Math.atan2(py - qy, px - qx);
        for (let k = 0; k < specs.per; k++) {
          const f = (k + 0.35 + rnd() * 0.4) / specs.per;
          const bx = qx + (px - qx) * f, by = qy + (py - qy) * f;
          for (const sd of [-1, 1]) {
            const la = ta + sd * (0.50 + rnd() * 0.72);
            const ll = specs.llen[0] + rnd() * (specs.llen[1] - specs.llen[0]);
            const lw = ll * specs.lwid * (0.82 + rnd() * 0.45);
            const back = rnd() < 0.42;
            const col = back ? mixc(P.dark, P.base, rnd() * 0.55) : mixc(P.base, P.light, rnd() * rnd());
            leaf(bx, by, ll, lw, la, col, back ? 0.90 : 0.94);
          }
        }
      }
    }
    // 樱花：点缀粉白花簇
    if (kind === 'cherry') {
      for (let c = 0; c < 13; c++) {
        const ca = rnd() * 6.2832, cr = 50 + rnd() * 150;
        const fx = cx + Math.cos(ca) * cr, fy = cy + Math.sin(ca) * cr * 0.85;
        const nf = 4 + (rnd() * 4 | 0);
        for (let f = 0; f < nf; f++) {
          const px = fx + (rnd() - 0.5) * 44, py = fy + (rnd() - 0.5) * 44;
          const pr = 5.5 + rnd() * 3.5;
          const pink = rnd() < 0.45 ? [246, 226, 232] : [236, 196, 206];
          for (let pt = 0; pt < 5; pt++) {
            const pa = pt / 5 * 6.2832 + rnd() * 0.3;
            ctx.fillStyle = C(mixc(pink, [255, 250, 252], rnd() * 0.35), 0.95);
            ctx.beginPath();
            ctx.arc(px + Math.cos(pa) * pr * 0.72, py + Math.sin(pa) * pr * 0.72, pr * 0.62, 0, 6.2832);
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(226,196,128,0.95)';
          ctx.beginPath(); ctx.arc(px, py, pr * 0.30, 0, 6.2832); ctx.fill();
        }
      }
    }
  }, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// 单根枝干：由 p0 到 p1 的锥形圆柱（开口），UV 沿高度拉伸
function _limbGeo(p0, p1, r0, r1, radial) {
  const d = new THREE.Vector3().subVectors(p1, p0);
  const len = d.length();
  if (len < 1e-4) return null;
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.applyQuaternion(q);
  g.translate(p0.x, p0.y, p0.z);
  return g;
}

function pushLimb(arr, g) { if (g) arr.push(g); }

function buildTreeTrunkGeo(kind) {
  const S = TREE_SPECS[kind];
  const rnd = mulberry32u(S.seed * 3 + 11);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const parts = [];
  const r = S.tR;
  // 根颈（略外扩）
  const root = _limbGeo(V3(0, 0, 0), V3(0, 0, Math.min(0.85, S.tTop * 0.2)), r * 1.45, r * 1.08, 8);
  if (root) parts.push(root);
  // 主干两段（轻微倾斜，避免笔直圆柱）
  const leanX = (rnd() - 0.5) * 0.22, leanY = (rnd() - 0.5) * 0.22;
  const mid = V3(leanX * 0.4, leanY * 0.4, S.tTop * 0.55);
  const top = V3(leanX, leanY, S.tTop);
  pushLimb(parts, _limbGeo(V3(0, 0, 0), mid, r, r * 0.80, 8));
  pushLimb(parts, _limbGeo(mid, top, r * 0.80, r * 0.58, 8));

  if (S.shape === 'conifer') {
    // 雪松：主干通到树梢，多层近水平侧枝（下长上短）
    pushLimb(parts, _limbGeo(top, V3(leanX, leanY, S.ct * 0.94), r * 0.55, r * 0.12, 7));
    const NB = 13;
    for (let i = 0; i < NB; i++) {
      const t = i / (NB - 1);
      const z = S.cb + 0.35 + (S.ct * 0.88 - S.cb) * t;
      const az = i * 2.39996 + rnd() * 0.7;
      const reach = S.R * (1.0 - 0.74 * t) * (0.82 + 0.36 * rnd());
      const droop = 0.10 + 0.22 * rnd();
      const p0 = V3(leanX * (z / S.tTop), leanY * (z / S.tTop), z);
      const p1 = V3(p0.x + Math.cos(az) * reach, p0.y + Math.sin(az) * reach, z - reach * droop);
      const br = r * (0.46 - 0.22 * t);
      pushLimb(parts, _limbGeo(p0, p1, br, br * 0.22, 6));
      // 二级小枝
      for (let k = 0; k < 2; k++) {
        const f = 0.45 + 0.35 * k + rnd() * 0.12;
        const q0 = p0.clone().lerp(p1, f);
        const a2 = az + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.5);
        const L2 = reach * (0.32 + 0.22 * rnd());
        const q1 = V3(q0.x + Math.cos(a2) * L2, q0.y + Math.sin(a2) * L2, q0.z - L2 * (0.10 + 0.20 * rnd()));
        pushLimb(parts, _limbGeo(q0, q1, br * 0.30, br * 0.10, 5));
      }
    }
    return mergeGeometries(parts, false);
  }

  // 阔叶 / 柱形（银杏）
  const NB = S.shape === 'column' ? 7 : 6;
  for (let i = 0; i < NB; i++) {
    const az = i / NB * 6.2832 + rnd() * 0.9;
    const z0 = S.tTop * (0.50 + 0.36 * rnd());
    const reach = S.R * (S.shape === 'column' ? 0.55 : 0.62 + 0.30 * rnd());
    const p0 = V3(leanX * (z0 / S.tTop), leanY * (z0 / S.tTop), z0);
    const p1 = V3(p0.x + Math.cos(az) * reach, p0.y + Math.sin(az) * reach, Math.min(S.ct - 0.35, z0 + (S.ct - z0) * (0.50 + 0.28 * rnd())));
    const br = r * (0.46 + 0.22 * rnd());
    pushLimb(parts, _limbGeo(p0, p1, br, br * 0.24, 6));
    for (let k = 0; k < 3; k++) {
      const f = 0.42 + 0.24 * k + rnd() * 0.10;
      const q0 = p0.clone().lerp(p1, f);
      const a2 = az + (rnd() < 0.5 ? 1 : -1) * (0.55 + rnd() * 0.75);
      const L2 = S.R * (0.26 + 0.26 * rnd());
      const q1 = V3(q0.x + Math.cos(a2) * L2, q0.y + Math.sin(a2) * L2, q0.z + (S.ct - q0.z) * (0.18 + 0.22 * rnd()));
      pushLimb(parts, _limbGeo(q0, q1, br * 0.34, br * 0.10, 5));
      for (let k2 = 0; k2 < 2; k2++) {
        const r0 = q0.clone().lerp(q1, 0.55 + 0.35 * k2);
        const a3 = a2 + (rnd() - 0.5) * 1.7;
        const L3 = L2 * (0.42 + 0.25 * rnd());
        const r1 = V3(r0.x + Math.cos(a3) * L3, r0.y + Math.sin(a3) * L3, r0.z + (S.ct - r0.z) * (0.10 + 0.16 * rnd()));
        pushLimb(parts, _limbGeo(r0, r1, br * 0.13, br * 0.045, 4));
      }
    }
  }
  return mergeGeometries(parts.filter(Boolean), false);
}

function buildTreeLeafGeo(kind) {
  const S = TREE_SPECS[kind];
  const rnd = mulberry32u(S.seed * 13 + 7);
  const base = new THREE.PlaneGeometry(1, 1);
  const geos = [];
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), Sc = new THREE.Vector3(1, 1, 1);
  const M = new THREE.Matrix4();
  const cz = (S.cb + S.ct) / 2;
  const rz = (S.ct - S.cb) / 2;
  const add = (x, y, z, rx, ry, rz2, size) => {
    E.set(rx, ry, rz2); Q.setFromEuler(E); P.set(x, y, z); Sc.set(size, size, size);
    M.compose(P, Q, Sc);
    const g = base.clone(); g.applyMatrix4(M);
    geos.push(g);
  };
  for (let i = 0; i < S.cards; i++) {
    if (S.shape === 'conifer') {
      // 水平层片：越靠下越长、越靠外越垂
      const t = Math.pow(rnd(), 0.85);
      const z = S.cb + 0.3 + (S.ct * 0.93 - S.cb - 0.3) * t;
      const tierR = S.R * (1.0 - 0.78 * t) * (0.55 + 0.55 * rnd());
      const az = rnd() * 6.2832;
      const rr = tierR * (0.55 + 0.45 * rnd());
      const x = Math.cos(az) * rr * 0.85, y = Math.sin(az) * rr * 0.85;
      const size = S.cs[0] + (S.cs[1] - S.cs[0]) * rnd() * (1 - 0.35 * t);
      const rx = -Math.PI / 2 + (rnd() - 0.5) * 1.1 + 0.18 * (t - 0.3);
      const rz2 = (rnd() - 0.5) * 0.9;
      add(x, y, z, rx, rnd() * 6.2832, rz2, size);
    } else if (S.shape === 'shrub') {
      const u = rnd(), th = rnd() * 6.2832, su = Math.sqrt(Math.max(0, 1 - u * u));
      const f = 0.45 + 0.62 * Math.pow(rnd(), 0.5);
      const x = su * Math.cos(th) * S.R * f, y = su * Math.sin(th) * S.R * f;
      const z = Math.max(0.18, 0.15 + Math.abs(u) * (S.ct - 0.15) * f * 1.05);
      const size = S.cs[0] + (S.cs[1] - S.cs[0]) * rnd();
      add(x, y, z, (rnd() - 0.5) * 2.4, rnd() * 6.2832, (rnd() - 0.5) * 1.6, size);
    } else {
      // 椭球壳 + 少量内部填充：先取随机方向，再偏向树冠外壳
      const u = rnd() * 2 - 1, th = rnd() * 6.2832, su = Math.sqrt(Math.max(0, 1 - u * u));
      const f = 0.50 + 0.50 * Math.pow(rnd(), 0.42);
      const x = su * Math.cos(th) * S.R * f, y = su * Math.sin(th) * S.R * f;
      const z = cz + u * rz * f * (S.shape === 'column' ? 1.02 : 0.98);
      const size = (S.cs[0] + (S.cs[1] - S.cs[0]) * rnd()) * (0.80 + 0.28 * f);
      add(x, y, z, (rnd() - 0.5) * 2.2, rnd() * 6.2832, (rnd() - 0.5) * 1.7, size);
    }
  }
  const out = mergeGeometries(geos, false);
  base.dispose();
  return out;
}

function upgradeTrees() {
  const leafMeshes = {
    platanus: 'TreeMesh_Platanus_1', sophora: 'TreeMesh_Sophora_1', ginkgo: 'TreeMesh_Ginkgo_1',
    pine: 'TreeMesh_Pine_1', camphor: 'TreeMesh_Camphor_1', cherry: 'TreeMesh_Ornamental_1', shrub: '6B_7_灌木',
  };
  const trunkMeshes = {
    platanus: 'TreeMesh_Platanus', sophora: 'TreeMesh_Sophora', ginkgo: 'TreeMesh_Ginkgo',
    pine: 'TreeMesh_Pine', camphor: 'TreeMesh_Camphor', cherry: 'TreeMesh_Ornamental',
  };
  const byName = {};
  root.traverse((o) => { if (o.isInstancedMesh && o.name) byName[o.name] = o; });
  let done = 0, cards = 0;
  for (const kind of Object.keys(leafMeshes)) {
    const lm = byName[leafMeshes[kind]];
    if (!lm) continue;
    try {
      if (!REALM['tex_' + kind]) REALM['tex_' + kind] = makeLeafClusterTex(kind);
      const mat = new THREE.MeshLambertMaterial({
        name: '树叶_写实_' + kind,
        map: REALM['tex_' + kind],
        color: 0xffffff,
        side: THREE.DoubleSide,
        alphaTest: 0.40,
        transparent: false,
        depthWrite: true,
      });
      const tm = trunkMeshes[kind] ? byName[trunkMeshes[kind]] : null;
      lm.geometry.dispose();
      lm.geometry = buildTreeLeafGeo(kind);
      lm.material = mat;
      lm.castShadow = true;
      lm.receiveShadow = false;
      if (tm) {
        const bark = tm.material;
        tm.geometry.dispose();
        tm.geometry = buildTreeTrunkGeo(kind);
        if (bark) { bark.roughness = 0.90; bark.metalness = 0.0; bark.needsUpdate = true; }
        tm.castShadow = true;
      } else if (kind === 'shrub') {
        lm.castShadow = true;
      }
      cards += lm.count * TREE_SPECS[kind].cards;
      done++;
    } catch (e) {
      console.warn('[写实模型] 树种构建失败', kind, e);
    }
  }
  REALM.trees = done;
  REALM.cards = cards;
  console.info(`[写实模型] 树木已替换 ${done} 个树种，叶簇面片约 ${fmt(cards)} 个`);
}

// ---------------------------- 纯色材质：世界坐标程序化纹理 ----------------------------
const REAL_GLSL = `
float rHash(vec2 p){ p = fract(p * vec2(127.31, 311.7)); p += dot(p, p + 34.56); return fract(p.x * p.y); }
float rNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = rHash(i), b = rHash(i+vec2(1.0,0.0)), c = rHash(i+vec2(0.0,1.0)), d = rHash(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float rFbm(vec2 p){ float v = 0.0, a = 0.5; for (int i=0;i<4;i++){ v += a*rNoise(p); p = p*2.03 + 17.3; a *= 0.5; } return v; }
`;

function injectRealShader(mat, key, body) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vRealW;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vRealW = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = 'varying vec3 vRealW;\n' + REAL_GLSL + '\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n' + body
    );
  };
  mat.customProgramCacheKey = () => 'real_' + key;
  mat.needsUpdate = true;
}

// 花带：暗绿枝叶底 + 团簇状花朵（颜色取材质自身 diffuseColor）
const FRAG_FLOWER = `
{
  vec2 p = vRealW.xy;
  float macro = rFbm(p * 0.42 + 3.1);
  float clump = rFbm(p * 2.30 + 7.7);
  float leafN = rNoise(p * 9.0) * 0.6 + rNoise(p * 21.0) * 0.4;
  float fleck = rNoise(p * 58.0 + 11.0);
  vec3 leafA = vec3(0.055, 0.090, 0.038);
  vec3 leafB = vec3(0.130, 0.190, 0.078);
  vec3 leaf = mix(leafA, leafB, clamp(clump * 0.95 + leafN * 0.30, 0.0, 1.0));
  float bloom = smoothstep(0.40, 0.62, clump * 0.66 + macro * 0.26 + fleck * 0.22);
  bloom *= smoothstep(0.24, 0.50, leafN + 0.30 * clump);
  vec3 blossom = diffuseColor.rgb * (0.92 + 0.42 * fleck + 0.25 * leafN);
  vec3 col = mix(leaf, blossom, bloom * 0.93);
  col *= 0.86 + 0.26 * macro;
  diffuseColor.rgb = col;
}
`;

// 广场石材铺装：0.95 m 见方石板 + 逐块色调 + 缝线 + 细颗粒
function fragPaver(slab, jointW) {
  return `
{
  vec2 p = vRealW.xy;
  vec2 q = p / ${slab.toFixed(2)};
  vec2 cell = floor(q);
  vec2 f = fract(q);
  float h = rHash(cell + 7.0);
  float tone = 0.88 + 0.24 * h;
  float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  float joint = smoothstep(0.0, ${jointW.toFixed(3)}, edge);
  float g1 = rNoise(p * 21.0);
  float g2 = rNoise(p * 64.0);
  vec3 col = diffuseColor.rgb * tone * (0.84 + 0.22 * g1 + 0.10 * g2);
  col *= mix(0.62, 1.0, joint);
  col *= 0.90 + 0.18 * rFbm(p * 0.17 + 4.0);
  diffuseColor.rgb = col;
}
`;
}

const FRAG_RUBBER = `
{
  vec2 p = vRealW.xy;
  float fine = rNoise(p * 38.0) * 0.55 + rNoise(p * 96.0) * 0.45;
  diffuseColor.rgb *= (0.78 + 0.40 * fine) * (0.90 + 0.20 * rFbm(p * 0.45 + 2.0));
}
`;

const FRAG_BRICK = `
{
  vec2 p = vRealW.xy;
  vec2 q = p / vec2(0.42, 0.115);
  q.x += step(0.5, fract(floor(q.y) * 0.5)) * 0.5;
  vec2 f = fract(q);
  vec2 cell = floor(q);
  float tone = 0.82 + 0.32 * rHash(cell + 3.0);
  float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  float joint = smoothstep(0.0, 0.055, edge);
  vec3 col = diffuseColor.rgb * tone * (0.84 + 0.26 * rNoise(p * 30.0));
  col *= mix(0.55, 1.0, joint);
  diffuseColor.rgb = col;
}
`;

const FRAG_ROOF_PLAIN = `
{
  vec2 p = vRealW.xy;
  float n = rFbm(p * 0.55 + 5.0) * 0.65 + rNoise(p * 16.0) * 0.35;
  diffuseColor.rgb *= 0.84 + 0.28 * n;
}
`;

function patchRealSolids() {
  const flowerCol = {
    '设施_花带_玫红': 0x9e4562, '设施_花带_金黄': 0xb9963c, '设施_花带_紫蓝': 0x6a5f9a,
    '设施_花带_绯红': 0x9c3f3e, '设施_花带_雪白': 0xcfc8bb, '设施_花带_橙红': 0xb9673a,
  };
  const seen = new Set();
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m.uuid)) continue;
      seen.add(m.uuid);
      const nm = m.name || '';
      if (flowerCol[nm] !== undefined) {
        m.color.setHex(flowerCol[nm]);
        m.roughness = 0.86; m.metalness = 0;
        injectRealShader(m, 'flower', FRAG_FLOWER); n++;
      } else if (nm === '设施_花带_砖沿') {
        m.color.setHex(0x9c7f68);
        m.roughness = 0.84;
        injectRealShader(m, 'brick', FRAG_BRICK); n++;
      } else if (nm === '铺装_中心_红棕陶土') {
        m.color.setHex(0xa2694f);
        m.roughness = 0.80;
        injectRealShader(m, 'pav_c_red', fragPaver(0.9, 0.030)); n++;
      } else if (nm === '铺装_中心_深灰玄武岩') {
        m.color.setHex(0x4e5155);
        m.roughness = 0.58;
        injectRealShader(m, 'pav_c_basalt', fragPaver(0.9, 0.026)); n++;
      } else if (nm === '铺装_中心_暖白花岗岩') {
        m.color.setHex(0xc9c4b8);
        m.roughness = 0.66;
        injectRealShader(m, 'pav_c_granite', fragPaver(0.9, 0.026)); n++;
      } else if (nm === '铺装_中心_中灰荔枝面') {
        m.color.setHex(0x8c8a85);
        m.roughness = 0.82;
        injectRealShader(m, 'pav_c_grey', fragPaver(0.9, 0.026)); n++;
      } else if (nm === '铺装_绿道_红色塑胶') {
        m.color.setHex(0x98453a);
        m.roughness = 0.82;
        injectRealShader(m, 'rubber', FRAG_RUBBER); n++;
      } else if (nm === '屋面_远景深灰') {
        m.color.setHex(0x6e7276);
        m.roughness = 0.92;
        injectRealShader(m, 'roofplain', FRAG_ROOF_PLAIN); n++;
      }
    }
  });
  REALM.solid = n;
  console.info(`[写实模型] 纯色材质程序化纹理 ${n} 个`);
}

// ---------------------------- 地面 / 立面写实贴图 ----------------------------
function loadRealTextures() {
  const loader = new THREE.TextureLoader();
  const colorFiles = [];
  for (const k of Object.keys(REAL_GROUND)) if (!colorFiles.includes(REAL_GROUND[k].tex)) colorFiles.push(REAL_GROUND[k].tex);
  const normalFiles = ['n_grain'];
  for (const k of Object.keys(REAL_FACADE)) normalFiles.push('n_' + REAL_FACADE[k][0]);
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const ver = '?v=' + REALM.version;
  const loadOne = (name, srgb, flipY) => new Promise((res, rej) => {
    loader.load('./assets/real/' + name + '.jpg' + ver, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = maxAniso;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      if (flipY !== undefined) t.flipY = flipY;
      t.needsUpdate = true;
      res(t);
    }, undefined, () => rej(new Error('real tex ' + name)));
  });
  const jobs = [];
  const out = {};
  for (const f of colorFiles) jobs.push(loadOne(f, true).then(t => { out[f] = t; }));
  for (const f of normalFiles) jobs.push(loadOne(f, false, false).then(t => { out[f] = t; }));
  return Promise.all(jobs).then(() => out);
}

function applyRealSurfaces(tex) {
  const seen = new Set();
  let n = 0, fn = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m.uuid)) continue;
      seen.add(m.uuid);
      const nm = m.name || '';
      const g = REAL_GROUND[nm];
      if (g && tex[g.tex]) {
        m.map = tex[g.tex];
        m.color.setHex(0xffffff);
        if (g.rough !== undefined) m.roughness = g.rough;
        if (g.nrm) {
          m.normalMap = tex['n_grain'];
          m.normalScale = new THREE.Vector2(g.nrm, g.nrm);
        }
        m.needsUpdate = true; n++;
        continue;
      }
      const f = REAL_FACADE[nm];
      if (f && tex['n_' + f[0]]) {
        m.normalMap = tex['n_' + f[0]];
        m.normalScale = new THREE.Vector2(f[1], f[1]);
        m.needsUpdate = true; fn++;
      }
    }
  });
  REALM.mats = n;
  REALM.facades = fn;
  REALM.tex = Object.keys(tex).length;
  REALM.ready = true;
  console.info(`[写实模型] 贴图 ${REALM.tex} 张，地面/铺装/屋面 ${n} 个、立面法线 ${fn} 个材质已替换`);
}

function upgradeRealModel() {
  try { upgradeTrees(); } catch (e) { console.warn('[写实模型] 树木升级失败', e); }
  try { patchRealSolids(); } catch (e) { console.warn('[写实模型] 纯色材质升级失败', e); }
  loadRealTextures().then((tex) => {
    applyRealSurfaces(tex);
  }).catch((e) => {
    console.warn('[写实模型] 贴图加载失败', e);
    REALM.ready = true;
  });
}

// ------------------------------ 城市街景细节补全（CITYD） ------------------------------
// 在不改动模型源文件与原始几何的前提下，于加载后追加「街景级」细节：
// 建筑立面（阳台 / 空调外机 / 檐口 / 沿街店招与橱窗）、道路（井盖 / 排水口 / 车位线与路侧停车）、
// 人行道设施（绿篱 / 垃圾桶 / 座椅 / 路名牌 / 限速与停车标识）。全部实例化或合并四边形，开销可控。
const CITYD = {
  ready: false, group: null, tex: {}, mats: {},
  stats: { spans: 0, balconies: 0, ac: 0, cornices: 0, shops: 0, signBoards: 0, manholes: 0, drains: 0, bays: 0, parked: 0, bins: 0, benches: 0, hedges: 0, poles: 0, removed: 0 },
};
const CD_ZAX = new THREE.Vector3(0, 0, 1);
const CD_FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
const CD_BOX = new THREE.BoxGeometry(1, 1, 1);
const CD_BOXU = new THREE.BoxGeometry(1, 1, 1);     // 单位盒（中心在原点）
const CD_CYL = (() => { const g = new THREE.CylinderGeometry(0.30, 0.265, 0.92, 12, 1, false); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.46); return g; })();
const CD_CIRCLE = new THREE.CircleGeometry(0.36, 16);
const CD_PLANE = new THREE.PlaneGeometry(0.70, 0.36);

function cdCanvas(w, h, draw, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function cdUV(x, y, w, h, W, H) { return [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H]; }
function cdGeoInit() { return { pos: [], uv: [], idx: [] }; }
function cdQuadPts(g, p0, p1, p2, p3, u0, v0, u1, v1) {
  const b = g.pos.length / 3;
  g.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
  g.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
  g.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
}
function cdGeoMesh(g, mat, name, shadow) {
  if (!g.pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
  geo.setIndex(g.idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.name = name; m.castShadow = !!shadow; m.receiveShadow = true;
  CITYD.group.add(m);
  return m;
}
function cdInst(geo, mat, items, name, cast, recv) {
  if (!items || !items.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  im.name = name;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    q.setFromAxisAngle(CD_ZAX, it.yaw || 0);
    p.set(it.x, it.y, it.z); s.set(it.sx || 1, it.sy || 1, it.sz || 1);
    m.compose(p, q, s); im.setMatrixAt(i, m);
    if (it.col) im.setColorAt(i, it.col);
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = !!cast; im.receiveShadow = !!recv;
  CITYD.group.add(im);
  return im;
}
function cdDistSeg(x, y, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay; const ll = ex * ex + ey * ey;
  let t = ll > 1e-9 ? ((x - ax) * ex + (y - ay) * ey) / ll : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - (ax + ex * t), y - (ay + ey * t));
}

// ---------------------------- 程序化贴图（店招 / 橱窗 / 道路标识 / 井盖 / 排水口 / 空调外机 / 绿篱 / 桶 / 雨棚） ----------------------------
function cdMakeTextures() {
  const T = CITYD.tex, R = mulberry32u(20261230);

  // ---- 店招图集 4×8 格（每格 512×128，共 32 种店名）----
  const SIGNS = [
    ['便民超市', '24H 生活超市'], ['瑞幸咖啡', 'COFFEE · 烘焙'], ['兰州牛肉面', '拉面 · 烤串'], ['沙县小吃', '国民小吃'],
    ['蜜雪冰城', '冰饮 · 奶茶'], ['龙子湖大药房', '健康药房'], ['中国移动', '营业厅'], ['郑州银行', '24H 自助银行'],
    ['唯美造型', '美发 · 烫染'], ['鲜果时光', '水果 · 生鲜'], ['烟酒茶行', '名烟名酒'], ['文具书店', '文具 · 图书'],
    ['汽修洗车', '快修 · 美容'], ['宠爱宠物', '宠物医院'], ['洁净干洗', '干洗 · 护理'], ['早餐包子铺', '现包 · 现蒸'],
    ['老味道烩面', '郑州烩面'], ['烧烤大排档', '夜宵 · 啤酒'], ['一点点奶茶', '手作茶饮'], ['鲜花坊', '鲜花 · 绿植'],
    ['明亮眼镜', '验光配镜'], ['康乐口腔', '口腔诊所'], ['起点教育', '课后托管'], ['安家房产', '二手房 · 租赁'],
    ['快递驿站', '收发 · 寄存'], ['巴奴火锅', '毛肚火锅'], ['麦香面包房', '现烤面包'], ['如家酒店', '快捷住宿'],
    ['美宜佳', '便利店'], ['百果园', '新鲜水果'], ['大参林', '连锁药店'], ['华为体验店', '手机 · 数码'],
  ];
  const BG = [['#b5352a', '#7e1e16', '#fff8ec'], ['#1c4f8a', '#0f345f', '#ffffff'], ['#1e6f48', '#124a30', '#ffffff'], ['#c67c1a', '#945a10', '#ffffff'], ['#33251c', '#1f1610', '#f0cf8a'], ['#efe9db', '#d6cdb8', '#b5352a'], ['#0e6570', '#09464e', '#ffffff'], ['#5e2a80', '#3e1a56', '#ffffff']];
  T.shopSign = cdCanvas(2048, 1024, (ctx) => {
    for (let i = 0; i < 32; i++) {
      const cx = (i % 4) * 512, cy = Math.floor(i / 4) * 128;
      const [nm, sub] = SIGNS[i]; const [c1, c2, fg] = BG[i % BG.length];
      ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, 512, 128); ctx.clip();
      const g = ctx.createLinearGradient(0, cy, 0, cy + 128); g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.fillRect(cx, cy, 512, 128);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(cx, cy, 14, 128); ctx.fillRect(cx + 498, cy, 14, 128);
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (let s = 0; s < 5; s++) { ctx.save(); ctx.translate(cx + 398 + s * 24, cy + 64); ctx.rotate(-0.5); ctx.fillRect(0, -110, 10, 220); ctx.restore(); }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(cx + 7, cy + 7, 498, 114);
      ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 62px ${CD_FONT}`; ctx.fillText(nm, cx + 256, cy + 50);
      ctx.globalAlpha = 0.86; ctx.font = `400 22px ${CD_FONT}`; ctx.fillText(sub, cx + 256, cy + 99);
      ctx.restore();
    }
  });

  // ---- 橱窗图集 4×3 格（每格 384×256：货架 / 药店 / 咖啡 / 餐饮 / 服装 / 面包 / 营业厅 / 银行 / 水果 / 烩面 / 卷帘 / 玻璃门）----
  T.shopGlass = cdCanvas(1536, 768, (ctx) => {
    const pal = [
      ['#f2f0e8', '#d9d4c4'], ['#eef5ee', '#cfe3d6'], ['#3a2a1e', '#241811'], ['#7c2317', '#4a120b'],
      ['#d9d6d0', '#b9b4ab'], ['#f3e2c4', '#dcc199'], ['#f6efe6', '#f0d9bf'], ['#dfe9f3', '#b9cfe4'],
      ['#e8f1de', '#c7dcb6'], ['#f0e0c8', '#d5b78f'], ['#a9adb2', '#7e8287'], ['#b9c6cf', '#8fa1ad'],
    ];
    const cols = ['#e2574c', '#f0b23f', '#4f9ed6', '#58a86b', '#e78fb3', '#f5e6c8', '#8e6bd1', '#f08a4b', '#ffffff'];
    for (let i = 0; i < 12; i++) {
      const ox = (i % 4) * 384, oy = Math.floor(i / 4) * 256;
      ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, 384, 256); ctx.clip();
      const g = ctx.createLinearGradient(0, oy, 0, oy + 256); g.addColorStop(0, pal[i][0]); g.addColorStop(1, pal[i][1]);
      ctx.fillStyle = g; ctx.fillRect(ox, oy, 384, 256);
      if (i === 10) {                                   // 卷帘门
        ctx.fillStyle = '#8e9196'; ctx.fillRect(ox, oy, 384, 256);
        ctx.strokeStyle = 'rgba(40,42,46,0.5)'; ctx.lineWidth = 2;
        for (let y = oy + 8; y < oy + 256; y += 11) { ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + 384, y); ctx.stroke(); }
        ctx.fillStyle = 'rgba(30,32,36,0.35)'; ctx.fillRect(ox, oy + 200, 384, 56);
      } else if (i === 11) {                             // 玻璃门
        ctx.fillStyle = '#7e8f9a'; ctx.fillRect(ox + 70, oy + 14, 244, 242);
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(ox + 82, oy + 24, 90, 230);
        ctx.fillStyle = '#2a2d31'; ctx.fillRect(ox + 186, oy + 22, 12, 234);
        ctx.fillStyle = '#cfd3d6'; ctx.fillRect(ox + 170, oy + 138, 9, 42); ctx.fillRect(ox + 205, oy + 138, 9, 42);
        ctx.fillStyle = 'rgba(240,240,235,0.92)'; ctx.font = `600 20px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.fillText('推  PUSH', ox + 140, oy + 84);
        ctx.fillStyle = '#1f6d4a'; ctx.fillRect(ox + 70, oy + 14, 244, 26);
      } else {
        ctx.fillStyle = 'rgba(255,250,235,0.95)';
        for (let lx = ox + 34; lx < ox + 360; lx += 78) ctx.fillRect(lx, oy + 14, 46, 7);
        ctx.fillStyle = 'rgba(30,26,22,0.25)'; ctx.fillRect(ox, oy + 208, 384, 48);
        if (i === 2 || i === 3 || i === 5 || i === 9) {   // 餐饮 / 咖啡 / 面包
          ctx.fillStyle = 'rgba(60,38,24,0.85)'; ctx.fillRect(ox, oy + 168, 384, 30);
          ctx.fillStyle = 'rgba(30,18,10,0.75)'; ctx.fillRect(ox + 30, oy + 198, 324, 58);
          for (let lx = ox + 70; lx < ox + 360; lx += 88) {
            ctx.fillStyle = 'rgba(255,214,140,0.35)'; ctx.beginPath(); ctx.arc(lx, oy + 58, 28, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,214,140,0.95)'; ctx.beginPath(); ctx.arc(lx, oy + 58, 13, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = 'rgba(20,14,10,0.6)';
          for (let lx = ox + 40; lx < ox + 360; lx += 96) { ctx.fillRect(lx, oy + 150, 34, 46); ctx.beginPath(); ctx.arc(lx + 17, oy + 140, 13, 0, Math.PI * 2); ctx.fill(); }
        } else if (i === 6 || i === 7) {                  // 营业厅 / 银行
          ctx.fillStyle = 'rgba(240,240,240,0.9)'; ctx.fillRect(ox + 24, oy + 120, 336, 88);
          ctx.fillStyle = i === 6 ? '#ff7a1a' : '#0e5aa7'; ctx.fillRect(ox + 24, oy + 120, 336, 22);
          ctx.fillStyle = 'rgba(40,50,60,0.8)';
          for (let lx = ox + 44; lx < ox + 330; lx += 72) ctx.fillRect(lx, oy + 156, 46, 34);
          ctx.fillStyle = 'rgba(30,30,34,0.55)'; ctx.fillRect(ox + 60, oy + 90, 60, 34);
        } else {                                          // 货架 + 商品
          for (let ry = oy + 52; ry < oy + 190; ry += 40) {
            ctx.fillStyle = 'rgba(58,48,40,0.55)'; ctx.fillRect(ox + 16, ry + 30, 352, 5);
            for (let rx = ox + 22; rx < ox + 360; rx += 16) {
              if (R() < 0.18) continue;
              ctx.fillStyle = cols[(R() * cols.length) | 0]; ctx.globalAlpha = 0.82 + R() * 0.18;
              const hh = 14 + R() * 12; ctx.fillRect(rx, ry + 30 - hh, 11, hh);
            }
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath(); ctx.moveTo(ox + 250, oy); ctx.lineTo(ox + 330, oy); ctx.lineTo(ox + 250, oy + 256); ctx.lineTo(ox + 170, oy + 256); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2a2c30'; ctx.lineWidth = 20; ctx.strokeRect(ox + 10, oy + 10, 364, 236);
      ctx.fillStyle = '#33363a'; ctx.fillRect(ox, oy + 228, 384, 28);
      ctx.restore();
    }
  });

  // ---- 道路标识图集 1024×512 ----
  //  y 0..64 / 64..128：各 4 块路名牌（256×64）；y 128..256 / 256..384：各 8 块方形标志（128×128）；y 384..512：4 块宽牌（256×128）
  const BOARDS = ['平安大道', '明理路', '龙子湖外环', '文苑北路', '修业街', '龙子湖内环', '心怡路', '祭城路'];
  const SQ = (() => {
    const arr = [];
    for (let i = 0; i < 8; i++) arr.push({ kind: i === 0 ? 'speed40' : i === 1 ? 'park' : i === 2 ? 'nopark' : i === 3 ? 'bus' : i === 4 ? 'speed60' : i === 5 ? 'slow' : i === 6 ? 'school' : 'nohorn' });
    const arr2 = ['parkL', 'parkR', 'charge', 'wc', 'ticket', 'center', 'exit', 'in'];
    return { row0: arr, row1: arr2 };
  })();
  T.roadAtlas = cdCanvas(1024, 512, (ctx) => {
    // 路名牌
    for (let i = 0; i < 8; i++) {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 64;
      ctx.fillStyle = '#17498c'; ctx.fillRect(x, y, 256, 64);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(x + 5, y + 5, 246, 54);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 38px ${CD_FONT}`; ctx.fillText(BOARDS[i], x + 128, y + 33);
    }
    // 方形标志
    const drawSq = (kind, x, y) => {
      const cx = x + 64, cy = y + 64;
      ctx.fillStyle = '#f4f4f0'; ctx.fillRect(x, y, 128, 128);
      if (kind === 'speed40' || kind === 'speed60') {
        ctx.beginPath(); ctx.arc(cx, cy, 54, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.strokeStyle = '#c1272d'; ctx.lineWidth = 14; ctx.stroke();
        ctx.fillStyle = '#1b1b1b'; ctx.font = `700 56px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(kind === 'speed40' ? '40' : '60', cx, cy + 2);
      } else if (kind === 'park' || kind === 'parkL' || kind === 'parkR' || kind === 'charge') {
        ctx.fillStyle = '#15529e'; ctx.fillRect(x + 4, y + 4, 120, 120);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeRect(x + 10, y + 10, 108, 108);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (kind === 'charge') { ctx.font = `700 74px ${CD_FONT}`; ctx.fillText('⚡', cx, cy + 2); }
        else { ctx.font = `700 84px ${CD_FONT}`; ctx.fillText('P', cx, cy - 6); ctx.font = `700 26px ${CD_FONT}`; ctx.fillText(kind === 'parkL' ? '←' : kind === 'parkR' ? '→' : '', cx, cy + 46); }
      } else if (kind === 'nopark' || kind === 'nohorn') {
        ctx.fillStyle = '#15529e'; ctx.fillRect(x + 4, y + 4, 120, 120);
        ctx.beginPath(); ctx.arc(cx, cy, 50, 0, Math.PI * 2); ctx.strokeStyle = '#c1272d'; ctx.lineWidth = 11; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - 36, cy - 36); ctx.lineTo(cx + 36, cy + 36); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = `700 30px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(kind === 'nopark' ? '停' : '鸣', cx - 16, cy + 22);
      } else if (kind === 'bus') {
        ctx.fillStyle = '#1a6ab0'; ctx.fillRect(x + 4, y + 4, 120, 120);
        ctx.fillStyle = '#fff'; ctx.fillRect(x + 30, y + 38, 68, 44); ctx.fillStyle = '#1a6ab0';
        ctx.fillRect(x + 36, y + 46, 24, 16); ctx.fillRect(x + 66, y + 46, 24, 16);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 44, y + 86, 8, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x + 84, y + 86, 8, 0, 7); ctx.fill();
        ctx.font = `700 22px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.fillText('公交站', cx, y + 112);
      } else {
        ctx.fillStyle = kind === 'wc' ? '#1b6f8a' : kind === 'school' ? '#d9a300' : '#15529e'; ctx.fillRect(x + 4, y + 4, 120, 120);
        ctx.fillStyle = '#fff'; ctx.font = `700 40px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const map = { slow: '慢行', school: '学校', wc: 'WC', ticket: '售票', center: '游客\n中心', exit: '出口', in: '入口' };
        const tx = map[kind] || '慢'; const parts = String(tx).split('\n');
        parts.forEach((p, k) => ctx.fillText(p, cx, cy + (k - (parts.length - 1) / 2) * 40));
      }
    };
    for (let i = 0; i < 8; i++) drawSq(SQ.row0[i].kind, i * 128, 128);
    for (let i = 0; i < 8; i++) drawSq(SQ.row1[i], i * 128, 256);
    // 宽牌
    const wide = [['龙子湖公园', '#6b4a2a'], ['龙子湖湿地', '#6b4a2a'], ['停车场入口', '#15529e'], ['地下车库', '#15529e']];
    for (let i = 0; i < 4; i++) {
      const x = i * 256, y = 384;
      ctx.fillStyle = wide[i][1]; ctx.fillRect(x, y, 256, 128);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeRect(x + 6, y + 6, 244, 116);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 46px ${CD_FONT}`; ctx.fillText(wide[i][0], x + 128, y + 58);
      ctx.font = `400 22px ${CD_FONT}`; ctx.fillText(i < 2 ? 'LONGZIHU PARK' : (i === 2 ? 'P  ENTRANCE' : 'UNDERGROUND  PARKING'), x + 128, y + 98);
    }
  });

  // ---- 空调外机 ----
  T.ac = cdCanvas(128, 96, (ctx) => {
    ctx.fillStyle = '#d9dbd6'; ctx.fillRect(0, 0, 128, 96);
    ctx.fillStyle = '#c3c6c1'; ctx.fillRect(0, 0, 128, 10); ctx.fillRect(0, 86, 128, 10);
    ctx.strokeStyle = 'rgba(90,94,98,0.55)'; ctx.lineWidth = 2;
    for (let y = 14; y < 84; y += 7) { ctx.beginPath(); ctx.moveTo(52, y); ctx.lineTo(122, y); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(26, 48, 21, 0, Math.PI * 2); ctx.fillStyle = '#b7bab5'; ctx.fill();
    ctx.strokeStyle = '#8e9290'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(26, 48, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(26, 48, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#9ea29e'; ctx.beginPath(); ctx.arc(26, 48, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a8aba7'; ctx.fillRect(6, 38, 8, 20);
  });

  // ---- 垃圾桶 ----
  T.bin = cdCanvas(128, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#356b50'); g.addColorStop(1, '#204434');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#1b3a2c'; ctx.fillRect(0, 0, 128, 16);
    ctx.fillStyle = 'rgba(230,236,226,0.85)'; ctx.fillRect(0, 40, 128, 46);
    ctx.fillStyle = '#2c5a44'; ctx.font = `700 26px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('垃圾', 64, 56);
    ctx.font = `700 14px ${CD_FONT}`; ctx.fillText('分类投放 · 人人有责', 64, 76);
    ctx.fillStyle = '#2f6249'; ctx.fillRect(0, 112, 128, 16);
  });

  // ---- 井盖 ----
  T.manhole = cdCanvas(256, 256, (ctx) => {
    ctx.fillStyle = '#3b3936'; ctx.fillRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    const ring = (r, w, col) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
    ctx.fillStyle = '#474440'; ctx.beginPath(); ctx.arc(0, 0, 124, 0, Math.PI * 2); ctx.fill();
    ring(118, 6, '#2a2826'); ring(96, 4, '#5a5651'); ring(54, 5, '#2f2d2a');
    ctx.strokeStyle = '#2f2d2a'; ctx.lineWidth = 7;
    for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate(k * Math.PI / 4 + 0.2); ctx.fillStyle = '#33312e'; ctx.fillRect(-6, -92, 12, 30); ctx.restore(); }
    ctx.fillStyle = '#5c5852'; ctx.fillRect(-22, -22, 44, 44);
    ctx.fillStyle = '#3b3936'; ctx.fillRect(-14, -14, 28, 28);
    ctx.fillStyle = '#77726a'; ctx.font = `700 26px ${CD_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('雨', 0, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let k = 0; k < 60; k++) { const a = R() * 6.28, r = 30 + R() * 88; ctx.fillRect(Math.cos(a) * r, Math.sin(a) * r, 3, 2); }
  });

  // ---- 排水口 ----
  T.drain = cdCanvas(128, 64, (ctx) => {
    ctx.fillStyle = '#5f6164'; ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#26282a'; ctx.fillRect(4, 4, 120, 56);
    ctx.fillStyle = '#0c0d0e';
    for (let x = 10; x < 122; x += 13) ctx.fillRect(x, 9, 7, 46);
    ctx.strokeStyle = 'rgba(180,184,188,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(4, 4, 120, 56);
  });

  // ---- 绿篱 ----
  T.hedge = cdCanvas(256, 256, (ctx) => {
    ctx.fillStyle = '#274523'; ctx.fillRect(0, 0, 256, 256);
    const gs = ['#2f5a2a', '#3a6b30', '#447a37', '#2a4f26', '#4f8840', '#1f3a1e', '#5a9247'];
    for (let k = 0; k < 1500; k++) {
      ctx.fillStyle = gs[(R() * gs.length) | 0]; ctx.globalAlpha = 0.55 + R() * 0.4;
      const x = R() * 256, y = R() * 256, r = 4 + R() * 9;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, R() * 3.14, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });

  // ---- 雨棚条纹 ----
  T.awning = cdCanvas(128, 64, (ctx) => {
    for (let x = 0; x < 128; x += 32) {
      ctx.fillStyle = '#b4473b'; ctx.fillRect(x, 0, 16, 64);
      ctx.fillStyle = '#efe6d2'; ctx.fillRect(x + 16, 0, 16, 64);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0, 54, 128, 10);
  });
}

// ---------------------------- 材质 ----------------------------
function cdMakeMaterials() {
  const M = CITYD.mats;
  M.shopGlass = new THREE.MeshStandardMaterial({ name: '街景_橱窗', map: CITYD.tex.shopGlass, emissiveMap: CITYD.tex.shopGlass, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.34, metalness: 0.0 });
  M.shopSign = new THREE.MeshStandardMaterial({ name: '街景_店招', map: CITYD.tex.shopSign, emissiveMap: CITYD.tex.shopSign, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.55, metalness: 0.0 });
  M.awning = new THREE.MeshStandardMaterial({ name: '街景_雨棚', map: CITYD.tex.awning, roughness: 0.82, side: THREE.DoubleSide });
  M.signs = new THREE.MeshStandardMaterial({ name: '街景_标识牌', map: CITYD.tex.roadAtlas, roughness: 0.5, metalness: 0.1 });
  M.ac = new THREE.MeshStandardMaterial({ name: '街景_空调外机', map: CITYD.tex.ac, roughness: 0.62, metalness: 0.18 });
  M.balcony = new THREE.MeshStandardMaterial({ name: '街景_阳台板', color: 0xd8d2c4, roughness: 0.85 });
  M.rail = new THREE.MeshStandardMaterial({ name: '街景_阳台栏板', color: 0x7d838a, roughness: 0.42, metalness: 0.55 });
  M.cornice = new THREE.MeshStandardMaterial({ name: '街景_檐口', color: 0xd9d3c5, roughness: 0.8 });
  M.hedge = new THREE.MeshStandardMaterial({ name: '街景_绿篱', map: CITYD.tex.hedge, roughness: 0.92 });
  M.bin = new THREE.MeshStandardMaterial({ name: '街景_垃圾桶', map: CITYD.tex.bin, roughness: 0.5, metalness: 0.35 });
  M.bench = new THREE.MeshStandardMaterial({ name: '街景_座椅', vertexColors: true, roughness: 0.68, metalness: 0.2 });
  M.manhole = new THREE.MeshStandardMaterial({ name: '街景_井盖', map: CITYD.tex.manhole, roughness: 0.7, metalness: 0.42, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  M.drain = new THREE.MeshStandardMaterial({ name: '街景_排水口', map: CITYD.tex.drain, roughness: 0.55, metalness: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  M.parkLine = new THREE.MeshStandardMaterial({ name: '街景_车位线', color: 0xe8e8e0, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  M.pole = new THREE.MeshStandardMaterial({ name: '街景_立杆', color: 0x4b5157, roughness: 0.45, metalness: 0.6 });
  if (ULTRA && ULTRA.ready) {
    for (const k of ['shopGlass', 'shopSign', 'rail', 'ac']) if (ULTRA.envMats.indexOf(M[k]) < 0) ULTRA.envMats.push(M[k]);
    ULTRA.envDirty = true;
  }
}

// ---------------------------- 建筑立面提取（由合并网格 + triToBuilding 还原每栋楼的竖直墙面） ----------------------------
function cdExtractFacades() {
  const B = BUILDINGS.length;
  const maps = new Array(B);
  let tri = 0;
  for (const mesh of buildingMeshes) {
    const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
    if (!idx) continue;
    const nTri = idx.count / 3;
    for (let t = 0; t < nTri; t++) {
      const bid = triToBuilding[tri + t];
      if (bid == null || bid < 0 || !BUILDINGS[bid]) continue;
      const i0 = idx.getX(t * 3), i1 = idx.getX(t * 3 + 1), i2 = idx.getX(t * 3 + 2);
      const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
      const bx = pos.getX(i1), by = pos.getY(i1), bz = pos.getZ(i1);
      const cx = pos.getX(i2), cy = pos.getY(i2), cz = pos.getZ(i2);
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-9) continue;
      if (Math.abs(nz) / len > 0.35) continue;
      const hl = Math.hypot(nx, ny);
      if (hl < 1e-6) continue;
      nx /= hl; ny /= hl;
      const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3;
      const box = BUILDINGS[bid].box, bcx = (box.min.x + box.max.x) * 0.5, bcy = (box.min.y + box.max.y) * 0.5;
      if (nx * bcx + ny * bcy > nx * mx + ny * my) { nx = -nx; ny = -ny; }     // 法线统一朝建筑外
      const qnx = Math.round(nx * 100) / 100, qny = Math.round(ny * 100) / 100;
      const ql = Math.hypot(qnx, qny) || 1; const cnx = qnx / ql, cny = qny / ql;
      const d = cnx * mx + cny * my;
      const dq = Math.round(d * 10) / 10;
      const key = qnx + '|' + qny + '|' + dq;
      let mp = maps[bid]; if (!mp) { mp = maps[bid] = new Map(); }
      let grp = mp.get(key);
      const tx = -cny, ty = cnx;
      const ta = tx * ax + ty * ay, tb = tx * bx + ty * by, tc = tx * cx + ty * cy;
      const t0 = Math.min(ta, tb, tc), t1 = Math.max(ta, tb, tc);
      const z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
      if (!grp) { grp = { nx: cnx, ny: cny, tx, ty, d: dq, zmin: z0, zmax: z1, iv: [[t0, t1]] }; mp.set(key, grp); }
      else {
        grp.iv.push([t0, t1]);
        if (z0 < grp.zmin) grp.zmin = z0;
        if (z1 > grp.zmax) grp.zmax = z1;
      }
    }
    tri += nTri;
  }
  const bSpans = new Array(B);
  let spans = 0;
  for (let b = 0; b < B; b++) {
    const out = bSpans[b] = [];
    const mp = maps[b]; if (!mp) continue;
    for (const grp of mp.values()) {
      grp.iv.sort((p, q) => p[0] - q[0]);
      let cur = null;
      const merged = [];
      for (const iv of grp.iv) {
        if (!cur) { cur = [iv[0], iv[1]]; continue; }
        if (iv[0] <= cur[1] + 1.2) { if (iv[1] > cur[1]) cur[1] = iv[1]; }
        else { merged.push(cur); cur = [iv[0], iv[1]]; }
      }
      if (cur) merged.push(cur);
      for (const iv of merged) {
        const L = iv[1] - iv[0];
        if (L < 2.4 || grp.zmax - grp.zmin < 2.0) continue;
        out.push({ nx: grp.nx, ny: grp.ny, tx: grp.tx, ty: grp.ty, d: grp.d, t0: iv[0], t1: iv[1], len: L, z0: grp.zmin, z1: grp.zmax, b });
        spans++;
      }
    }
  }
  CITYD.stats.spans = spans;
  return bSpans;
}

// ---------------------------- 建筑细节：阳台 / 空调外机 / 檐口 / 沿街店面 ----------------------------
const CD_CORR = [
  { ax: 515, ay: 438, bx: 1140, by: 500, r: 64, board: 0 },   // 平安大道
  { ax: 485, ay: -95, bx: 494, by: 735, r: 64, board: 1 },    // 明理路
];
function cdCorrOf(x, y) {
  let m = 1e9, ci = -1;
  for (let i = 0; i < CD_CORR.length; i++) {
    const c = CD_CORR[i]; const d = cdDistSeg(x, y, c.ax, c.ay, c.bx, c.by);
    if (d < m) { m = d; ci = i; }
  }
  return { d: m, i: ci };
}

function cdBuildBuildingDetails(bSpans) {
  const B = BUILDINGS.length;
  // 优先分：离两条主街走廊、中心广场、湖心岛、主视角目标越近越先做
  const hot = [[40, 440], [0, 420], [-820, -520], [20, 560]];
  const score = new Float32Array(B);
  for (let i = 0; i < B; i++) {
    const b = BUILDINGS[i], cx = (b.box.min.x + b.box.max.x) * 0.5, cy = (b.box.min.y + b.box.max.y) * 0.5;
    let s = cdCorrOf(cx, cy).d;
    for (const p of hot) s = Math.min(s, Math.hypot(cx - p[0], cy - p[1]));
    score[i] = s;
  }
  const order = Array.from({ length: B }, (_, i) => i).sort((a, b) => score[a] - score[b]);
  const R = mulberry32u(77123);

  // ---- 1) 阳台（住宅公寓 res_*）----
  const slabItems = [], railItems = [];
  const MAX_BALC = 24000;
  const railCols = { cream: 0x8f959c, gray: 0x62676e, terracotta: 0x77706a };
  let balcDone = 0;
  for (const bi of order) {
    if (balcDone >= MAX_BALC) break;
    const b = BUILDINGS[bi];
    if (!/^res_/.test(b.facade || '')) continue;
    const spans = bSpans[bi] || [];
    const h = Math.max(6, b.height || (b.box.max.z - b.box.min.z));
    const floors = Math.min(34, Math.max(3, Math.round(h / 3.05)));
    const fh = h / floors;
    const kind = /cream/.test(b.facade) ? 'cream' : /gray/.test(b.facade) ? 'gray' : 'terracotta';
    const slabCol = new THREE.Color(kind === 'cream' ? 0xdcd5c5 : kind === 'gray' ? 0xc9c9c6 : 0xd6c0ab);
    const railCol = new THREE.Color(railCols[kind]);
    let cnt = 0;
    for (const sp of spans) {
      if (sp.len < 7.5) continue;
      if (sp.z1 - sp.z0 < floors * fh * 0.55) continue;
      const bayW = 3.35, margin = 1.3;
      const nBay = Math.floor((sp.len - 2 * margin) / bayW);
      if (nBay < 1) continue;
      const start = sp.t0 + margin + bayW * 0.5 + ((sp.len - 2 * margin) - nBay * bayW) * 0.5;
      const yaw = Math.atan2(sp.ny, sp.nx) + Math.PI / 2;
      for (let k = 0; k < nBay; k++) {
        if (k % 3 === 2) continue;
        if (R() < 0.12) continue;
        const t = start + k * bayW;
        const px = sp.nx * sp.d + sp.tx * t, py = sp.ny * sp.d + sp.ty * t;
        for (let f = 1; f < floors; f++) {
          const fz = sp.z0 + f * fh;
          if (fz < 3.5) continue;
          if (fz + 1.35 > sp.z1 - 0.25) break;
          const k1 = 0.97 + R() * 0.06;
          slabItems.push({ x: px + sp.nx * 0.55, y: py + sp.ny * 0.55, z: fz - 0.07, yaw, sx: bayW - 0.55, sy: 1.12, sz: 0.15, col: slabCol.clone().multiplyScalar(k1) });
          railItems.push({ x: px + sp.nx * 1.075, y: py + sp.ny * 1.075, z: fz + 0.56, yaw, sx: bayW - 0.55, sy: 0.08, sz: 1.02, col: railCol.clone().multiplyScalar(0.92 + R() * 0.16) });
          cnt++; balcDone++;
          if (balcDone >= MAX_BALC) break;
        }
        if (balcDone >= MAX_BALC) break;
      }
      if (balcDone >= MAX_BALC) break;
    }
  }
  cdInst(CD_BOXU, CITYD.mats.balcony, slabItems, '街景_阳台板', true, true);
  cdInst(CD_BOXU, CITYD.mats.rail, railItems, '街景_阳台栏板', true, true);
  CITYD.stats.balconies = slabItems.length;

  // ---- 2) 空调外机 ----
  const acItems = [];
  const MAX_AC = 30000;
  const acCols = [0xcfcfc9, 0xc2c3be, 0xd6d4cd, 0xaeafaa, 0xc9c8c1];
  let acDone = 0;
  for (const bi of order) {
    if (acDone >= MAX_AC) break;
    const b = BUILDINGS[bi];
    if (/远景/.test(b.facade || '')) continue;
    const spans = bSpans[bi] || [];
    const h = Math.max(4, b.height || (b.box.max.z - b.box.min.z));
    const floors = Math.min(36, Math.max(2, Math.round(h / 3.1)));
    const fh = h / floors;
    const prob = /^res_/.test(b.facade) ? 0.26 : /^campus_/.test(b.facade) ? 0.12 : /podium|商业/.test(b.facade) ? 0.12 : 0.05;
    for (const sp of spans) {
      if (sp.len < 3.6 || sp.z1 - sp.z0 < 6) continue;
      if (sp.z1 - sp.z0 < floors * fh * 0.55) continue;
      const bayW = 3.45;
      const nBay = Math.floor(sp.len / bayW);
      if (nBay < 1) continue;
      const start = sp.t0 + (sp.len - nBay * bayW) * 0.5 + bayW * 0.5;
      const yaw0 = Math.atan2(sp.ny, sp.nx) + Math.PI / 2;
      for (let k = 0; k < nBay; k++) {
        for (let f = 1; f < floors; f++) {
          if (R() > prob) continue;
          const fz = sp.z0 + f * fh;
          if (fz + 1.05 > sp.z1 - 0.3) break;
          const t = start + k * bayW + (R() - 0.5) * 0.5;
          const px = sp.nx * sp.d + sp.tx * t, py = sp.ny * sp.d + sp.ty * t;
          acItems.push({ x: px + sp.nx * 0.17, y: py + sp.ny * 0.17, z: fz + 0.72 + R() * 0.2, yaw: yaw0 + (R() - 0.5) * 0.05, sx: 0.78, sy: 0.32, sz: 0.54, col: new THREE.Color(acCols[(R() * acCols.length) | 0]).multiplyScalar(0.92 + R() * 0.1) });
          acDone++;
          if (acDone >= MAX_AC) break;
        }
        if (acDone >= MAX_AC) break;
      }
      if (acDone >= MAX_AC) break;
    }
  }
  cdInst(CD_BOXU, CITYD.mats.ac, acItems, '街景_空调外机', false, true);
  CITYD.stats.ac = acItems.length;

  // ---- 3) 檐口 ----
  const corItems = [];
  for (let bi = 0; bi < B; bi++) {
    const b = BUILDINGS[bi];
    if (/远景/.test(b.facade || '')) continue;
    const col = /res_cream|campus_white|podium/.test(b.facade || '') ? 0xdcd6c8 : /campus_red/.test(b.facade || '') ? 0xd2cabb : /campus_gray/.test(b.facade || '') ? 0xc6c6c2 : /office|石材/.test(b.facade || '') ? 0xc2beb4 : 0xcac5b9;
    for (const sp of (bSpans[bi] || [])) {
      if (sp.z1 < 4) continue;
      const t = (sp.t0 + sp.t1) * 0.5;
      const px = sp.nx * sp.d + sp.tx * t, py = sp.ny * sp.d + sp.ty * t;
      corItems.push({ x: px + sp.nx * 0.16, y: py + sp.ny * 0.16, z: sp.z1 - 0.17, yaw: Math.atan2(sp.ny, sp.nx) + Math.PI / 2, sx: sp.len + 0.35, sy: 0.44, sz: 0.34, col: new THREE.Color(col).multiplyScalar(0.94 + R() * 0.1) });
      if (corItems.length >= 14000) break;
    }
    if (corItems.length >= 14000) break;
  }
  cdInst(CD_BOXU, CITYD.mats.cornice, corItems, '街景_檐口', false, true);
  CITYD.stats.cornices = corItems.length;

  // ---- 4) 沿街店面（玻璃橱窗 + 店招 + 雨棚）----
  const gGlass = cdGeoInit(), gSign = cdGeoInit(), gAwn = cdGeoInit();
  const SW = 1536, SH = 768, GW = 384, GH = 256;     // 橱窗图集
  const AW = 2048, AH = 1024, CW = 512, CH = 128;    // 店招图集
  let modules = 0;
  const used = new Set();
  const dbs = CITYD.dbgShop = { near: 0, facing: 0, geom: 0, rejFace: [], rejGeom: 0 };
  for (let bi = 0; bi < B; bi++) {
    const b = BUILDINGS[bi];
    if (/远景/.test(b.facade || '')) continue;
    if (!bSpans[bi]) continue;
    for (const sp of bSpans[bi]) {
      if (sp.len < 3.8 || sp.z0 > 1.6 || sp.z1 < 4.0) continue;
      const midx = (sp.t0 + sp.t1) * 0.5;
      const mx = sp.nx * sp.d + sp.tx * midx, my = sp.ny * sp.d + sp.ty * midx;
      const cr = cdCorrOf(mx, my);
      if (cr.d > 46) { continue; }
      dbs.near++;
      const cor = CD_CORR[cr.i];
      // 朝向街道
      const sx = (cor.ax + cor.bx) * 0.5 - mx, sy = (cor.ay + cor.by) * 0.5 - my;
      // 更准确：取走廊线段上最近点方向
      const ex = cor.bx - cor.ax, ey = cor.by - cor.ay, ll = ex * ex + ey * ey;
      let tt = ll > 1e-9 ? ((mx - cor.ax) * ex + (my - cor.ay) * ey) / ll : 0; tt = Math.max(0, Math.min(1, tt));
      const dx = cor.ax + ex * tt - mx, dy = cor.ay + ey * tt - my; const dl = Math.hypot(dx, dy) || 1;
      if ((sp.nx * dx + sp.ny * dy) / dl < 0.35) { if (dbs.rejFace.length < 6) dbs.rejFace.push([+((sp.nx * dx + sp.ny * dy) / dl).toFixed(2), +cr.d.toFixed(1), Math.round(mx), Math.round(my)]); continue; }
      dbs.facing++;
      const keyB = bi + '|' + Math.round(mx) + '|' + Math.round(my);
      if (used.has(keyB)) continue; used.add(keyB);

      const zBot = 0.24;
      const zTopG = Math.min(3.55, sp.z1 - 1.05);
      const zSignB = zTopG + 0.06, zSignT = Math.min(sp.z1 - 0.06, zSignB + 1.02);
      if (zTopG - zBot < 1.8 || zSignT - zSignB < 0.45) { dbs.rejGeom++; continue; }
      dbs.geom++;
      let t = sp.t0 + 0.25;
      const tEnd = sp.t1 - 0.25;
      while (t < tEnd - 2.2 && modules < 460) {
        let w = 3.5 + R() * 1.35;
        if (t + w > tEnd) w = tEnd - t;
        if (w < 2.2) break;
        const ta = t, tb = t + w;
        const axx = sp.nx * sp.d + sp.tx * ta, ayy = sp.ny * sp.d + sp.ty * ta;
        const bxx = sp.nx * sp.d + sp.tx * tb, byy = sp.ny * sp.d + sp.ty * tb;
        const nOff = 0.09;
        const pA = [axx + sp.nx * nOff, ayy + sp.ny * nOff], pB = [bxx + sp.nx * nOff, byy + sp.ny * nOff];
        // 橱窗
        let cell = (R() * 10) | 0;                      // 0..9 常规；10 卷帘、11 玻璃门
        if (R() < 0.07) cell = 10; else if (R() < 0.12) cell = 11;
        const gx = (cell % 4) * GW, gy = Math.floor(cell / 4) * GH;
        let [u0, v0, u1, v1] = cdUV(gx, gy, GW, GH, SW, SH);
        cdQuadPts(gGlass, [pA[0], pA[1], zBot], [pB[0], pB[1], zBot], [pB[0], pB[1], zTopG], [pA[0], pA[1], zTopG], u0, v0, u1, v1);
        // 店招（外凸 0.16）
        const sOff = 0.17;
        const qA = [axx + sp.nx * sOff, ayy + sp.ny * sOff], qB = [bxx + sp.nx * sOff, byy + sp.ny * sOff];
        const sc = (R() * 32) | 0;
        const sx0 = (sc % 4) * CW, sy0 = Math.floor(sc / 4) * CH;
        [u0, v0, u1, v1] = cdUV(sx0, sy0, CW, CH, AW, AH);
        cdQuadPts(gSign, [qA[0], qA[1], zSignB], [qB[0], qB[1], zSignB], [qB[0], qB[1], zSignT], [qA[0], qA[1], zSignT], u0, v0, u1, v1);
        // 雨棚
        if (R() < 0.30) {
          const az = zSignB + 0.02, az2 = az - 0.52, aOut = 1.05;
          const a0 = [axx + sp.nx * 0.06, ayy + sp.ny * 0.06], a1 = [bxx + sp.nx * 0.06, byy + sp.ny * 0.06];
          const b0 = [axx + sp.nx * aOut, ayy + sp.ny * aOut], b1 = [bxx + sp.nx * aOut, byy + sp.ny * aOut];
          cdQuadPts(gAwn, [b0[0], b0[1], az2], [b1[0], b1[1], az2], [a1[0], a1[1], az], [a0[0], a0[1], az], 0, 0, 1, 1);
        }
        modules++;
        t = tb;
      }
    }
  }
  cdGeoMesh(gGlass, CITYD.mats.shopGlass, '街景_沿街橱窗', false);
  cdGeoMesh(gSign, CITYD.mats.shopSign, '街景_沿街店招', false);
  cdGeoMesh(gAwn, CITYD.mats.awning, '街景_沿街雨棚', false);
  CITYD.stats.shops = modules;
}

// ---------------------------- 道路与街道家具（依赖 traffic.json 的路网，由 setupTraffic 末尾回调） ----------------------------
function cdRoadSample(r, s) {
  const cum = r._cum, p = r.p; let k = 1;
  while (k < cum.length - 1 && cum[k] < s) k++;
  const seg = (cum[k] - cum[k - 1]) || 1;
  const t = Math.max(0, Math.min(1, (s - cum[k - 1]) / seg));
  const ax = p[k - 1][0], ay = p[k - 1][1], az = p[k - 1][2];
  const ex = p[k][0] - ax, ey = p[k][1] - ay, ez = p[k][2] - az;
  return { x: ax + ex * t, y: ay + ey * t, z: az + ez * t, tx: ex / seg, ty: ey / seg };
}

function cdBuildRoads(TR) {
  const roads = TR && TR.roads;
  if (!roads || !roads.length) return;
  const R = mulberry32u(90210);
  const gk = (cx, cy) => cx * 100003 + cy;

  // ---- 路面顶点栅格（仅用于校验半幅路宽；估不准时按道路等级回退）----
  const CELL = 12, grid = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || o.material.name !== '路面_沥青') return;
    const p = o.geometry.attributes.position, e = o.matrixWorld.elements; if (!p) return;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
      const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12], wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
      const k = gk(Math.floor(wx / CELL), Math.floor(wy / CELL));
      let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(wx, wy);
    }
  });
  function estHalf(x, y, tx, ty) {
    const nx = -ty, ny = tx; let posH = 0, negH = 0;
    const c0x = Math.floor(x / CELL), c0y = Math.floor(y / CELL);
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
      const arr = grid.get(gk(c0x + dx, c0y + dy)); if (!arr) continue;
      for (let j = 0; j < arr.length; j += 2) {
        const rx = arr[j] - x, ry = arr[j + 1] - y;
        const t = rx * tx + ry * ty; if (t > 2.2 || t < -2.2) continue;
        const lat = rx * nx + ry * ny; const a = Math.abs(lat);
        if (a < 1.6 || a > 26) continue;
        if (lat > 0) { if (!posH || lat < posH) posH = lat; }
        else { if (!negH || a < negH) negH = a; }
      }
    }
    return [posH, negH];
  }

  // ---- 树木栅格（避免街道家具与树打架）----
  const TG = 8, treeGrid = new Map();
  root.traverse((o) => {
    if (!o.isInstancedMesh || !/^TreeMesh_/.test(o.name || '') || /_1$/.test(o.name)) return;
    const e = o.matrixWorld.elements, a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const lx = a[i * 16 + 12], ly = a[i * 16 + 13], lz = a[i * 16 + 14];
      const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12], wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
      const k = gk(Math.floor(wx / TG), Math.floor(wy / TG));
      let arr = treeGrid.get(k); if (!arr) { arr = []; treeGrid.set(k, arr); }
      arr.push(wx, wy);
    }
  });
  function nearTree(x, y, rad) {
    const r2 = rad * rad, cx = Math.floor(x / TG), cy = Math.floor(y / TG);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const arr = treeGrid.get(gk(cx + dx, cy + dy)); if (!arr) continue;
      for (let j = 0; j < arr.length; j += 2) { const ddx = arr[j] - x, ddy = arr[j + 1] - y; if (ddx * ddx + ddy * ddy < r2) return true; }
    }
    return false;
  }

  // 按与主街走廊的距离排序，由近及远布置（预算优先给街道视角与核心区）
  const list = [];
  for (const r of roads) {
    if (!r || !r.L || r.L < 16) continue;
    const m = cdRoadSample(r, r.L * 0.5);
    const c = cdCorrOf(m.x, m.y);
    if (c.d > 420) continue;
    list.push({ r, d: c.d });
  }
  list.sort((a, b) => a.d - b.d);

  const manholes = [], drains = [], hedges = [], bins = [], benches = [], poles = [];
  const gSign = cdGeoInit(), gLine = cdGeoInit();
  const parked = [];
  let bayTotal = 0;
  const CAP = { mh: 900, dr: 800, hg: 1500, bn: 420, bc: 300, pl: 260, bay: 300, pk: 280 };
  const seen = { mh: new Set(), dr: new Set(), hg: new Set(), bn: new Set(), bc: new Set(), sg: new Set() };
  const uniq = (set, x, y, cell) => { const k = gk(Math.round(x / cell), Math.round(y / cell)); if (set.has(k)) return false; set.add(k); return true; };
  const addBoard = (x, y, zc, normalX, normalY, cellRect, w, h) => {
    const rx = -normalY, ry = normalX;
    const p0 = [x - rx * w / 2, y - ry * w / 2, zc - h / 2], p1 = [x + rx * w / 2, y + ry * w / 2, zc - h / 2];
    const p2 = [x + rx * w / 2, y + ry * w / 2, zc + h / 2], p3 = [x - rx * w / 2, y - ry * w / 2, zc + h / 2];
    const [x0, y0, ww, hh] = cellRect;
    const [u0, v0, u1, v1] = cdUV(x0, y0, ww, hh, 1024, 512);
    cdQuadPts(gSign, p0, p1, p2, p3, u0, v0, u1, v1);
  };
  const boardCell = (i) => [(i % 4) * 256, Math.floor(i / 4) * 64, 256, 64];
  const sqCell = (i) => [(i % 8) * 128, i < 8 ? 128 : 256, 128, 128];
  const addPaint = (r, s0, s1, lat0, lat1, zOff) => {
    const a = cdRoadSample(r, s0), b = cdRoadSample(r, s1);
    const lnx = -a.ty, lny = a.tx, lmx = -b.ty, lmy = b.tx;
    const z = a.z + (zOff || 0.035);
    const A0 = [a.x + lnx * lat0, a.y + lny * lat0, z], A1 = [a.x + lnx * lat1, a.y + lny * lat1, z];
    const B0 = [b.x + lmx * lat0, b.y + lmy * lat0, z], B1 = [b.x + lmx * lat1, b.y + lmy * lat1, z];
    const cr = (A1[0] - A0[0]) * (B0[1] - A0[1]) - (A1[1] - A0[1]) * (B0[0] - A0[0]);
    if (cr > 0) cdQuadPts(gLine, A0, B0, B1, A1, 0, 0, 1, 1); else cdQuadPts(gLine, A0, A1, B1, B0, 0, 0, 1, 1);
  };

  for (const ent of list) {
    const r = ent.r, L = r.L, corrD = ent.d;
    const fb = r.v >= 14 ? 12 : r.v >= 12 ? 7 : r.v >= 11 ? 6.4 : r.v >= 9 ? 4.6 : 4.0;
    let eL = 0, eR = 0, nL = 0, nR = 0;
    for (const s of [0.32, 0.5, 0.68]) {
      const p = cdRoadSample(r, L * s); const h = estHalf(p.x, p.y, p.tx, p.ty);
      if (h[0] > fb * 0.65 && h[0] < fb * 1.35) { eL += h[0]; nL++; }
      if (h[1] > fb * 0.65 && h[1] < fb * 1.35) { eR += h[1]; nR++; }
    }
    let left = nL ? Math.min(fb * 1.15, eL / nL) : fb;
    let right = nR ? Math.min(fb * 1.15, eR / nR) : fb;
    left = Math.max(3.4, Math.min(14, left)); right = Math.max(3.4, Math.min(14, right));
    const main = r.v >= 11.5;
    const dense = corrD < 110;

    // 井盖
    for (let s = 14; s < L - 14 && manholes.length < CAP.mh; s += (main ? 44 : 56) + R() * 12) {
      const p = cdRoadSample(r, s);
      const side = R() < 0.5 ? -1 : 1;
      const lat = main ? side * Math.min(left, right) * 0.36 : side * (Math.min(left, right) * 0.3);
      const x = p.x - p.ty * lat, y = p.y + p.tx * lat;
      if (!uniq(seen.mh, x, y, 12)) continue;
      manholes.push({ x, y, z: p.z + 0.045, yaw: R() * 6.28 });
    }
    // 排水口（主路两侧路缘）
    if (main) {
      for (const side of [1, -1]) {
        const halfS = side > 0 ? left : right;
        for (let s = 18; s < L - 18 && drains.length < CAP.dr; s += 26 + R() * 7) {
          if (R() < 0.15) continue;
          const p = cdRoadSample(r, s);
          const lat = side * (halfS - 0.45);
          const x = p.x - p.ty * lat, y = p.y + p.tx * lat;
          if (!uniq(seen.dr, x, y, 8)) continue;
          drains.push({ x, y, z: p.z + 0.032, yaw: Math.atan2(p.ty, p.tx) });
        }
      }
    }
    // 绿篱（主路两侧人行道内，避开树）
    if (main && dense) {
      for (const side of [1, -1]) {
        const halfS = side > 0 ? left : right;
        const off = halfS + 2.05;
        for (let s = 12; s < L - 16 && hedges.length < CAP.hg; s += 5.4) {
          if (R() < 0.45) continue;
          const p = cdRoadSample(r, s + 2.05);
          const x = p.x - p.ty * side * off, y = p.y + p.tx * side * off;
          if (nearTree(x, y, 2.0)) continue;
          const pe = cdRoadSample(r, Math.min(L - 0.5, s + 4.1));
          if (nearTree(pe.x - pe.ty * side * off, pe.y + pe.tx * side * off, 1.4)) continue;
          if (!uniq(seen.hg, x, y, 7)) continue;
          hedges.push({ x, y, z: 0.15 + 0.29, yaw: Math.atan2(p.ty, p.tx), sx: 4.05, sy: 0.74, sz: 0.58 });
        }
      }
    }
    // 垃圾桶 / 座椅（主路 74/120 m，支路 110/175 m）
    const stepBin = main ? 72 : 108, stepBench = main ? 118 : 175;
    for (let s = 20, i = 0; s < L - 14; s += stepBin + R() * 26, i++) {
      const side = R() < 0.5 ? 1 : -1;
      const halfS = side > 0 ? left : right;
      const p = cdRoadSample(r, s);
      if (bins.length < CAP.bn) {
        const off = halfS + 1.45;
        const x = p.x - p.ty * side * off, y = p.y + p.tx * side * off;
        if (!nearTree(x, y, 1.1) && uniq(seen.bn, x, y, 16)) bins.push({ x, y, z: 0.15, yaw: R() * 6.28 });
      }
      if (benches.length < CAP.bc && R() < 0.55) {
        const sb = s + stepBench * 0.45;
        if (sb < L - 12) {
          const pb = cdRoadSample(r, sb);
          const off = halfS + 2.4;
          const x = pb.x - pb.ty * side * off, y = pb.y + pb.tx * side * off;
          if (!nearTree(x, y, 1.9) && uniq(seen.bc, x, y, 22)) benches.push({ x, y, z: 0.15, yaw: Math.atan2(pb.ty, pb.tx) + (side < 0 ? Math.PI : 0) });
        }
      }
    }
    // 路名牌 / 方形标志
    for (let s = 30, i = 0; s < L - 20 && poles.length < CAP.pl; s += (main ? 120 : 170) + R() * 46, i++) {
      const side = (i % 2 === 0) ? 1 : -1;
      const halfS = side > 0 ? left : right;
      const p = cdRoadSample(r, s);
      const off = halfS + 1.55;
      const x = p.x - p.ty * side * off, y = p.y + p.tx * side * off;
      if (nearTree(x, y, 1.1) || !uniq(seen.sg, x, y, 18)) continue;
      poles.push({ x: x - p.tx * 0.06, y: y - p.ty * 0.06, z: 1.55, yaw: 0, sx: 0.085, sy: 0.085, sz: 3.1 });
      const nX = -p.tx, nY = -p.ty;
      if (i % 3 === 0) {
        const kind = [0, 1, 4, 3, 2, 0][(R() * 6) | 0];
        addBoard(x + nX * 0.06, y + nY * 0.06, 2.58, nX, nY, sqCell(kind), 0.64, 0.64);
      } else {
        const c = cdCorrOf(x, y);
        let bi = c.i === 0 ? 0 : c.i === 1 ? 1 : (R() < 0.5 ? 2 : 4);
        if (R() < 0.18) bi = 3; else if (R() < 0.1) bi = 5 + ((R() * 3) | 0);
        addBoard(x + nX * 0.06, y + nY * 0.06, 2.7, nX, nY, boardCell(bi), 1.85, 0.46);
      }
    }
    // 路侧停车区（低速支路 / 居住区道路）
    if (corrD <= 340 && r.v <= 11.5 && L >= 32 && bayTotal < CAP.bay) {
      const halfP = (nR && (eR / nR) >= 3.4 && (eR / nR) <= 7.6) ? Math.min(fb * 1.1, eR / nR) : (r.v >= 10.5 ? 5.6 : 4.2);
      const bayLen = 5.65, depth = 2.1;
      const nBay = Math.min(6, Math.floor((L - 16) / bayLen));
      if (nBay >= 2 && halfP >= depth + 1.6) {
        const s0 = 8, halfS = halfP;
        const latOuter = -(halfS - depth), latInner = -(halfS - 0.14);
        addPaint(r, s0, s0 + nBay * bayLen, latOuter - 0.06, latOuter + 0.06);
        for (let k = 0; k <= nBay; k++) { const ss = s0 + k * bayLen; addPaint(r, ss - 0.06, ss + 0.06, latOuter, latInner); }
        for (let k = 0; k < nBay; k++) {
          const ss = s0 + (k + 0.5) * bayLen;
          const p = cdRoadSample(r, ss);
          if (R() < 0.62 && parked.length < CAP.pk) {
            const d = halfS - depth * 0.5 - 0.04;
            const x = p.x + p.ty * d, y = p.y - p.tx * d;
            parked.push({ x: x + (R() - 0.5) * 0.5 * p.tx, y: y + (R() - 0.5) * 0.5 * p.ty, z: p.z, yaw: Math.atan2(p.ty, p.tx) + (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.05 });
          }
        }
        bayTotal += nBay;
        // P 标志
        const ps = cdRoadSample(r, Math.max(3, s0 - 2.5));
        const pxx = ps.x - ps.ty * (halfS + 1.5), pyy = ps.y + ps.tx * (halfS + 1.5);
        if (!nearTree(pxx, pyy, 1.1) && poles.length < CAP.pl + 40) {
          poles.push({ x: pxx, y: pyy, z: 1.5, yaw: 0, sx: 0.075, sy: 0.075, sz: 3.0 });
          addBoard(pxx - ps.tx * 0.05, pyy - ps.ty * 0.05, 2.55, -ps.tx, -ps.ty, sqCell(1), 0.62, 0.62);
        }
      }
    }
  }

  // ---- 生成几何 ----
  cdInst(CD_CIRCLE, CITYD.mats.manhole, manholes, '街景_井盖', false, true);
  cdInst(CD_PLANE, CITYD.mats.drain, drains, '街景_排水口', false, true);
  cdInst(CD_BOXU, CITYD.mats.hedge, hedges, '街景_绿篱', true, true);
  cdInst(CD_CYL, CITYD.mats.bin, bins, '街景_垃圾桶', true, true);
  cdInst(cdBenchGeo(), CITYD.mats.bench, benches, '街景_座椅', true, true);
  cdInst(CD_BOXU, CITYD.mats.pole, poles, '街景_标牌立杆', true, true);
  cdGeoMesh(gSign, CITYD.mats.signs, '街景_道路标识牌', false);
  cdGeoMesh(gLine, CITYD.mats.parkLine, '街景_车位线', false);

  CITYD.stats.manholes = manholes.length;
  CITYD.stats.drains = drains.length;
  CITYD.stats.hedges = hedges.length;
  CITYD.stats.bins = bins.length;
  CITYD.stats.benches = benches.length;
  CITYD.stats.poles = poles.length;
  CITYD.stats.signBoards = Math.round(gSign.pos.length / 12);
  CITYD.stats.bays = bayTotal;
  CITYD.stats.parked = parked.length;

  cdParkedCars(TR, parked);
}

function cdBenchGeo() {
  if (CITYD._benchGeo) return CITYD._benchGeo;
  const parts = [];
  const add = (w, d, h, x, y, z, col) => {
    const g = new THREE.BoxGeometry(w, d, h); g.translate(x, y, z);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col);
    for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  };
  // 座面木条（3 条）+ 靠背（2 条），冷色金属腿
  add(1.7, 0.13, 0.055, 0, -0.18, 0.45, 0xa97646);
  add(1.7, 0.13, 0.055, 0, 0.0, 0.45, 0x9c6c3f);
  add(1.7, 0.13, 0.055, 0, 0.18, 0.45, 0xa97646);
  add(1.7, 0.055, 0.13, 0, 0.27, 0.68, 0x9c6c3f);
  add(1.7, 0.055, 0.13, 0, 0.27, 0.86, 0xa97646);
  add(0.06, 0.5, 0.45, -0.72, 0, 0.225, 0x3c4045);
  add(0.06, 0.5, 0.45, 0.72, 0, 0.225, 0x3c4045);
  add(0.06, 0.06, 0.5, -0.72, 0.26, 0.68, 0x3c4045);
  add(0.06, 0.06, 0.5, 0.72, 0.26, 0.68, 0x3c4045);
  const g = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  CITYD._benchGeo = g;
  return g;
}

function cdParkedCars(TR, list) {
  if (!list.length || !TR || !TR.meshes) return;
  const groups = new Map();
  for (const m of TR.meshes) {
    const c = m.mesh.count; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(m);
  }
  const want = ['车漆_白', '车漆_银', '车漆_红', '车漆_黑', '车漆_珍珠白'];
  const chosen = [];
  for (const [cnt, arr] of groups) {
    if (arr.length !== 8) continue;
    const paint = arr.find(x => /^车漆_/.test((x.mesh.material && x.mesh.material.name) || ''));
    if (!paint) continue;
    const pn = paint.mesh.material.name;
    if (want.indexOf(pn) >= 0 && !chosen.some(c => c.pn === pn)) chosen.push({ pn, arr });
    if (chosen.length >= 4) break;
  }
  if (!chosen.length) return;
  const grp = new THREE.Group(); grp.name = '街景_路侧停车';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const fwd = new THREE.Vector3(), e = new THREE.Vector3(1, 0, 0);
  chosen.forEach((c, gi) => {
    const src = c.arr[0].mesh;
    src.getMatrixAt(0, m); m.premultiply(src.matrixWorld);
    m.decompose(p, q, s);
    fwd.set(1, 0, 0).applyQuaternion(q);
    const yaw0 = Math.atan2(fwd.y, fwd.x);
    const subs = list.filter((_, i) => i % chosen.length === gi);
    if (!subs.length) return;
    for (const part of c.arr) {
      const sm = part.mesh;
      const im = new THREE.InstancedMesh(sm.geometry, sm.material, subs.length);
      for (let i = 0; i < subs.length; i++) {
        const it = subs[i];
        dq.setFromAxisAngle(CD_ZAX, it.yaw - yaw0); dq.multiply(q);
        p.set(it.x, it.y, it.z + 0.02);
        m.compose(p, dq, s);
        im.setMatrixAt(i, m);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true;
      grp.add(im);
    }
  });
  if (!grp.children.length) return;
  CITYD.group.add(grp);
  CITYD._parkedGroup = grp;
}

// ---------------------------- 入口与时序联动 ----------------------------
function cdSyncEmissive(key) {
  const night = key === 'night', dusk = key === 'dusk';
  const M = CITYD.mats; if (!M.shopGlass) return;
  M.shopGlass.emissiveIntensity = night ? 0.66 : (dusk ? 0.46 : 0.24);
  M.shopSign.emissiveIntensity = night ? 0.52 : (dusk ? 0.38 : 0.16);
}
CITYD.setTime = function (key) { cdSyncEmissive(key); if (CITYD._parkedGroup) cdSyncEmissive(key); };

// 去除原模型中位置错误、明显多余的模型：跨湖步行桥（7O_跨湖步行桥）的 4 个实例全部落在湖心岛内陆
// （横在道路与绿地上、并非跨湖），看起来像漂浮的浅蓝长条 → 移除。只有当它的全部实例都位于岛心 430 m 内才删，
// 避免误删真正架在湖面上的桥。
function cdCleanRedundant() {
  const CENX = 34, CENY = 570, INNER = 430, rm = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!/^7O_跨湖步行桥/.test(o.name || '')) return;
    if (!o.isInstancedMesh) { rm.push(o); return; }
    const a = o.instanceMatrix.array, mw = o.matrixWorld.elements;
    let allInner = true;
    for (let k = 0; k < o.count; k++) {
      const e = k * 16, x = a[e + 12], y = a[e + 13], z = a[e + 14];
      const wx = mw[0] * x + mw[4] * y + mw[8] * z + mw[12];
      const wy = mw[1] * x + mw[5] * y + mw[9] * z + mw[13];
      if (Math.hypot(wx - CENX, wy - CENY) > INNER) { allInner = false; break; }
    }
    if (allInner) rm.push(o);
  });
  rm.forEach((o) => {
    if (o.parent) o.parent.remove(o);
    try {
      for (const k in layerObjects) {
        const arr = layerObjects[k];
        if (Array.isArray(arr)) { const i = arr.indexOf(o); if (i >= 0) arr.splice(i, 1); }
      }
    } catch (e) {}
  });
  CITYD.stats.removed = rm.reduce((s, o) => s + (o.isInstancedMesh ? o.count : 1), 0);
  if (rm.length) console.info(`[街景细节] 去除多余模型：跨湖步行桥（实例全在岛内陆地）${CITYD.stats.removed} 个`);
}

function buildCityDetail() {
  try {
    CITYD.group = new THREE.Group(); CITYD.group.name = '城市街景细节层'; CITYD.group.userData._layer = 'facilities';
    CITYD.group.visible = true;
    cdMakeTextures();
    cdMakeMaterials();
    const bSpans = cdExtractFacades();
    cdBuildBuildingDetails(bSpans);
    root.add(CITYD.group);
    cdCleanRedundant();
    // 图层联动：建筑细节随「建筑单体」显隐，街道家具随后两者
    layerObjects.buildings.push(CITYD.group);
    layerObjects.facilities.push(CITYD.group);
    console.info(`[街景细节] 立面墙段 ${CITYD.stats.spans}，阳台 ${CITYD.stats.balconies}，空调外机 ${CITYD.stats.ac}，檐口 ${CITYD.stats.cornices}，店面 ${CITYD.stats.shops}`);
  } catch (e) {
    console.error('[街景细节] 构建失败', e);
  }
}

CITYD.buildRoads = function (TR) {
  try {
    cdBuildRoads(TR);
    CITYD.ready = true;
    if (CITYD._parkedGroup) {
      (layerObjects.cars = layerObjects.cars || []).push(CITYD._parkedGroup);
      layerObjects.facilities.push(CITYD._parkedGroup);
    }
    cdSyncEmissive(currentTime);
    $('street-detail-state') && ($('street-detail-state').textContent = '已补全');
    console.info(`[街景细节] 井盖 ${CITYD.stats.manholes}，排水口 ${CITYD.stats.drains}，绿篱 ${CITYD.stats.hedges}，垃圾桶 ${CITYD.stats.bins}，座椅 ${CITYD.stats.benches}，标识牌 ${CITYD.stats.signBoards}，车位 ${CITYD.stats.bays}，路侧停车 ${CITYD.stats.parked}`);
  } catch (e) {
    console.error('[街景细节] 道路部分失败', e);
  }
};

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
    renderer.info.autoReset = false;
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
function makeFarFacadeTex(rnd, floors, bays, wallCol, litProb, opts) {
  const W = 512, H = 512, ROOF = 46;
  const cvM = document.createElement('canvas'); cvM.width = W; cvM.height = H;
  const cvE = document.createElement('canvas'); cvE.width = W; cvE.height = H;
  const g = cvM.getContext('2d'), ge = cvE.getContext('2d');
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const shade = (h, d) => {
    const c = hex2rgb(h);
    const f = d >= 0 ? (v) => Math.round(v + (255 - v) * d) : (v) => Math.round(v * (1 + d));
    return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`;
  };
  // 墙面：下深上浅的轻微环境遮蔽 + 竖向雨水痕
  const wg = g.createLinearGradient(0, ROOF, 0, H);
  wg.addColorStop(0, shade(wallCol, 0.05));
  wg.addColorStop(0.55, shade(wallCol, 0.0));
  wg.addColorStop(1, shade(wallCol, -0.12));
  g.fillStyle = wg; g.fillRect(0, ROOF, W, H - ROOF);
  for (let i = 0; i < 30; i++) {
    const x = rnd() * W, w = 2 + rnd() * 10;
    g.fillStyle = `rgba(${rnd() < 0.5 ? '30,32,34' : '235,232,224'},${0.02 + rnd() * 0.035})`;
    g.fillRect(x, ROOF + rnd() * 40, w, H - ROOF);
  }
  // 屋顶：砾石灰面 + 女儿墙亮边 + 设备
  g.fillStyle = '#5d6266'; g.fillRect(0, 0, W, ROOF);
  for (let i = 0; i < 90; i++) {
    const v = 70 + rnd() * 55 | 0;
    g.fillStyle = `rgba(${v},${v + 2},${v + 4},0.35)`;
    g.fillRect(rnd() * W, rnd() * (ROOF - 8), 3 + rnd() * 9, 2 + rnd() * 3);
  }
  g.fillStyle = shade(wallCol, 0.24); g.fillRect(0, ROOF - 5, W, 5);
  g.fillStyle = 'rgba(20,22,24,0.35)'; g.fillRect(0, ROOF, W, 2);
  for (let i = 0; i < 5; i++) {
    const x = 20 + rnd() * (W - 70), w = 14 + rnd() * 26, hh = 8 + rnd() * 10;
    g.fillStyle = `rgb(${88 + rnd() * 30 | 0},${92 + rnd() * 30 | 0},${98 + rnd() * 30 | 0})`;
    g.fillRect(x, 10 + rnd() * 12, w, hh);
    g.fillStyle = 'rgba(20,22,24,0.35)'; g.fillRect(x, 10 + 15, w, 3);
  }
  // 立面：逐层楼板线 + 逐开间窗（渐变玻璃 / 窗帘 / 阳台 / 夜间亮窗）
  const fh = (H - ROOF) / floors, bw = W / bays;
  for (let r = 0; r < floors; r++) {
    const y0 = ROOF + r * fh;
    g.fillStyle = 'rgba(16,20,24,0.28)'; g.fillRect(0, y0 + fh * 0.87, W, Math.max(1, fh * 0.13));
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, y0 + fh * 0.85, W, 1);
    for (let b = 0; b < bays; b++) {
      const x0 = b * bw, pad = bw * 0.17, padv = fh * 0.21;
      const w = bw - 2 * pad, h2 = fh - 2 * padv;
      g.fillStyle = 'rgba(28,32,36,0.60)'; g.fillRect(x0 + pad - 1.5, y0 + padv - 1.5, w + 3, h2 + 3);
      const li = 0.62 + rnd() * 0.62;
      const gg = g.createLinearGradient(0, y0 + padv, 0, y0 + padv + h2);
      gg.addColorStop(0, `rgb(${Math.round(62 * li + 20)},${Math.round(78 * li + 22)},${Math.round(92 * li + 26)})`);
      gg.addColorStop(1, `rgb(${Math.round(26 * li + 8)},${Math.round(38 * li + 10)},${Math.round(50 * li + 12)})`);
      g.fillStyle = gg; g.fillRect(x0 + pad, y0 + padv, w, h2);
      if (rnd() < 0.30) { g.fillStyle = 'rgba(196,196,190,0.20)'; g.fillRect(x0 + pad, y0 + padv, w, h2 * (0.3 + rnd() * 0.4)); }
      if (rnd() < 0.12) { g.fillStyle = 'rgba(70,120,160,0.18)'; g.fillRect(x0 + pad, y0 + padv + h2 * 0.55, w, h2 * 0.45); }
      if (opts && opts.balcony && rnd() < 0.42) {
        g.fillStyle = 'rgba(214,210,200,0.34)'; g.fillRect(x0 + pad - 2, y0 + padv + h2 - 1.5, w + 4, 2.5);
        g.fillStyle = 'rgba(40,46,52,0.35)'; g.fillRect(x0 + pad - 1, y0 + padv + h2 - 3.5, w + 2, 2);
      }
      if (rnd() < litProb) {
        const warm = rnd() < 0.76, a = 0.42 + rnd() * 0.56;
        ge.fillStyle = warm
          ? `rgba(255,${Math.round(204 + rnd() * 26)},${Math.round(134 + rnd() * 32)},${a})`
          : `rgba(${Math.round(198 + rnd() * 32)},${Math.round(220 + rnd() * 24)},255,${a})`;
        ge.fillRect(x0 + pad, y0 + padv, w, h2);
      }
    }
  }
  // 竖向结构分缝（每两开间一明一暗）
  for (let b = 0; b < bays; b += 2) {
    g.fillStyle = 'rgba(255,255,255,0.055)'; g.fillRect(b * bw, ROOF, 1.2, H - ROOF);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(b * bw + 1.2, ROOF, 1.2, H - ROOF);
  }
  // 底层基座压暗
  g.fillStyle = 'rgba(20,22,24,0.22)'; g.fillRect(0, H - fh * 0.55, W, fh * 0.55);
  const map = new THREE.CanvasTexture(cvM); map.colorSpace = THREE.SRGBColorSpace;
  const em = new THREE.CanvasTexture(cvE); em.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, em]) {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  }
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
    const res = await fetch('./assets/far_city.json?v=20261230e');
    fc = await res.json();
  } catch (e) { console.warn('far_city.json 读取失败', e); return; }
  const group = new THREE.Group();
  group.name = '远景城市延伸';
  const rnd = mulberry32(20261229);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 1) 远景建筑（三档高度 → 三套楼层贴图）
  const buckets = [
    { key: 'low',  ref: 18, floors: 5,  bays: 6, wall: '#86817a', lit: 0.20, tintLo: 0.66, tintHi: 0.94, balcony: true },
    { key: 'mid',  ref: 40, floors: 12, bays: 8, wall: '#82827e', lit: 0.24, tintLo: 0.66, tintHi: 0.93 },
    { key: 'tall', ref: 80, floors: 22, bays: 9, wall: '#727c86', lit: 0.31, tintLo: 0.70, tintHi: 0.95 },
  ];
  let bcount = 0;
  for (const b of buckets) {
    const list = fc.buckets[b.key] || [];
    if (!list.length) continue;
    const tex = makeFarFacadeTex(rnd, b.floors, b.bays, b.wall, b.lit, b);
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
      const warm = rnd() * 0.12 - 0.04;                       // -0.04（冷灰）..0.08（暖米）
      col.setRGB(t * (1 + warm), t, t * (1 - warm * 0.85));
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
    const pal = [0x6b7458, 0x767e60, 0x5d684e, 0x7c7560, 0x6d6552];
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
  for (const m of FAR.bldMats) {
    m.emissiveIntensity = night * 1.22;
    // 远景墙体随时段调色：黄昏偏暖、夜间压暗（窗灯不受 color 影响仍亮）
    if (key === 'dusk') m.color.setRGB(1.0, 0.87, 0.78);
    else if (night > 0.9) m.color.setRGB(0.34, 0.40, 0.52);
    else m.color.setRGB(1, 1, 1);
  }
  if (FAR.patchMat) {
    if (key === 'dusk') FAR.patchMat.color.setRGB(1.0, 0.86, 0.74);
    else if (night > 0.9) FAR.patchMat.color.setRGB(0.22, 0.25, 0.33);
    else FAR.patchMat.color.setRGB(1, 1, 1);
  }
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
    const r = await fetch('./assets/scene_meta.json?v=20261230e');
    sceneMeta = await r.json();
    updateKPI(sceneMeta.data_stats || {});
    updateChart(sceneMeta.data_stats || {});
  } catch (e) {
    console.warn('scene_meta.json 读取失败', e);
  }
  $('load-stage').textContent = '正在加载城市模型（73 MB）…';
  $('load-bar').style.width = '8%';

  const loader = new GLTFLoader();
  loader.load(
    './assets/zhengzhou_04jubu.glb?v=20261230e',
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
      upgradeRealModel();
      buildCityDetail();
      initLampSystem();
      window.__CITY__ = {
        scene, root, renderer, BUILDINGS, buildingMeshes, controls, camera: () => activeCam, goPreset, applyTime,
        setLampSwitch, LAMP, FAR, waterUniforms, skyMat, ULTRA, setUltra, buildEnvMap, applyPostForTime, POST_CFG,
        REALM, upgradeRealModel, CITYD, buildCityDetail,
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
    if (ULTRA.ready && ULTRA.renderPass && ULTRA.renderPass.camera !== activeCam) ULTRA.renderPass.camera = activeCam;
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
    $('draw-info').textContent = (_frameDrawCalls || renderer.info.render.calls) + ' draw calls';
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
    const res = await fetch('./assets/traffic.json?v=20261230e');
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
  try { if (typeof CITYD !== 'undefined' && CITYD.buildRoads) CITYD.buildRoads(TRAFFIC); } catch (e) { console.error('[街景细节] 道路补全异常', e); }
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
let _frameDrawCalls = 0;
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
  renderer.info.reset();
  if (ULTRA.ready && ULTRA.renderPass && ULTRA.renderPass.camera !== activeCam) ULTRA.renderPass.camera = activeCam;
  if (ULTRA.on && ULTRA.ready && ULTRA.composer) ULTRA.composer.render();
  else renderer.render(scene, activeCam);
  _frameDrawCalls = renderer.info.render.calls;
  updateHUD();
}

init();
