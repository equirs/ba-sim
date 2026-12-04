import {
  DataArrayTexture,
  MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  type BufferGeometry,
  type WebGLProgramParametersWithUniforms,
} from "three";

/** A texture the cache export wrote: its pixels as 0xRRGGBB at full brightness, 0 for none, and how it scrolls. */
export interface ExportedTexture {
  readonly size: number;
  readonly speed: number;
  readonly direction: number;
  readonly pixels: readonly number[];
}

/** A model's textures as one array texture, with each layer's scroll in texture widths per client cycle. */
export interface ModelTextures {
  readonly array: DataArrayTexture;
  readonly scrolls: readonly Vector2[];
}

// RuneLite's GPU plugin moves a texture this many of its 128 pixels per unit of speed each client cycle, and repeats
// the scroll every 128 cycles
const SCROLL_UNIT = 1 / 128;
const SCROLL_CYCLES = 128;
const CYCLE_MS = 20;
// the scroll's direction by the texture's animation direction: 1 up the texture, 2 left, 3 down, 4 right
const DIRECTIONS: Readonly<Record<number, readonly [number, number]>> = {
  1: [0, -1],
  2: [-1, 0],
  3: [0, 1],
  4: [1, 0],
};

/** The client cycle that animated textures scroll by, shared by every textured model. */
export const textureCycle = { value: 0 };

/** Sets the cycle textures scroll by from the time, as the client's 20ms cycles. */
export function updateTextureCycle(nowMs: number): void {
  textureCycle.value = Math.floor(nowMs / CYCLE_MS) % SCROLL_CYCLES;
}

/** Builds a model's array texture, darkened to the brightness setting as the GPU plugin does, with no pixel see-through. */
export function modelTextures(textures: readonly ExportedTexture[], brightness: number): ModelTextures {
  const size = textures[0]!.size;
  const data = new Uint8Array(size * size * 4 * textures.length);
  const gamma = (channel: number) => Math.round(255 * Math.pow(channel / 255, brightness));
  textures.forEach((texture, layer) => {
    texture.pixels.forEach((rgb, i) => {
      const at = (layer * size * size + i) * 4;
      data[at] = gamma((rgb >> 16) & 255);
      data[at + 1] = gamma((rgb >> 8) & 255);
      data[at + 2] = gamma(rgb & 255);
      data[at + 3] = rgb === 0 ? 0 : 255;
    });
  });
  const array = new DataArrayTexture(data, size, size, textures.length);
  array.colorSpace = SRGBColorSpace;
  array.wrapS = RepeatWrapping;
  array.wrapT = RepeatWrapping;
  array.needsUpdate = true;
  const scrolls = textures.map(({ speed, direction }) => {
    const [u, v] = DIRECTIONS[direction] ?? [0, 0];
    return new Vector2(u * speed * SCROLL_UNIT, v * speed * SCROLL_UNIT);
  });
  return { array, scrolls };
}

/** Returns the textures a geometry from the cache export carries, if it has any. */
export function texturesOf(geometry: BufferGeometry): ModelTextures | undefined {
  return geometry.userData.textures as ModelTextures | undefined;
}

/**
 * Returns a vertex-colored material that draws textured faces as the GPU plugin does: the texel, scrolled by the
 * cycle, times the face's light in the vertex color. A texel without color is see-through.
 */
export function texturedMaterial({ array, scrolls }: ModelTextures): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.osrsTextures = { value: array };
    shader.uniforms.osrsScrolls = { value: scrolls };
    shader.uniforms.osrsCycle = textureCycle;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float texLayer;\nattribute vec2 texUv;\nflat out int vTexLayer;\nout vec2 vTexUv;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTexLayer = int(texLayer);\nvTexUv = texUv;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform highp sampler2DArray osrsTextures;
uniform vec2 osrsScrolls[${scrolls.length}];
uniform float osrsCycle;
flat in int vTexLayer;
in vec2 vTexUv;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (vTexLayer >= 0) {
  vec2 uv = vTexUv + osrsCycle * osrsScrolls[vTexLayer];
  vec4 texel = texture(osrsTextures, vec3(uv, float(vTexLayer)));
  if (texel.a < 1.0) discard;
  diffuseColor.rgb *= texel.rgb;
}`,
      );
  };
  // shaders differ by layer count, so models with as many layers share a program
  material.customProgramCacheKey = () => `osrs-textures-${scrolls.length}`;
  return material;
}
