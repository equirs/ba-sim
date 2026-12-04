import {
  Box3,
  type Camera,
  GLSL3,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  DoubleSide,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import type { Rgba } from "../../view";
import { toCanvas, type ViewSize } from "../clickbox";

const MAX_FEATHER = 4;

/** A model's meshes and how to outline them. */
export interface ModelOutline {
  readonly meshes: readonly Mesh[];
  readonly color: Rgba;
  readonly width: number;
  readonly feather: number;
}

// finds the distance to the nearest model pixel within the outline's width, and fades alpha toward the outer edge by
// the formula in RuneLite's ModelOutlineRenderer. Widths are in CSS pixels, which `ratio` scales to the buffer's.
const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform sampler2D mask;
  uniform vec2 texel;
  uniform vec4 color;
  uniform float width;
  uniform float faded;
  uniform float ratio;
  out vec4 fragColor;

  bool inModel(vec2 fragment) {
    return texture(mask, fragment * texel).a > 0.5;
  }

  void main() {
    if (inModel(gl_FragCoord.xy)) {
      discard;
    }
    int reach = int(ceil(width * ratio));
    float nearest = width + 1.0;
    for (int dy = -reach; dy <= reach; dy++) {
      for (int dx = -reach; dx <= reach; dx++) {
        float dist = length(vec2(dx, dy)) / ratio;
        if (dist < nearest && dist <= width && inModel(gl_FragCoord.xy + vec2(dx, dy))) {
          nearest = dist;
        }
      }
    }
    if (nearest > width) {
      discard;
    }
    float outer = width - nearest + 0.5;
    fragColor = vec4(color.rgb, color.a * (outer < faded ? outer / faded : 1.0));
  }
`;

/** Draws outlines around models' silhouettes over everything drawn so far, whatever stands in front of them. */
export class ModelOutlines {
  private readonly mask = new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  });
  private readonly maskMaterial = new MeshBasicMaterial({ depthTest: false, depthWrite: false, side: DoubleSide });
  private readonly ringMaterial = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      mask: { value: this.mask.texture },
      texel: { value: new Vector2() },
      color: { value: [0, 0, 0, 0] },
      width: { value: 0 },
      faded: { value: 0 },
      ratio: { value: 1 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.ringMaterial);
  private readonly quadCamera = new OrthographicCamera();

  constructor() {
    this.quad.frustumCulled = false;
  }

  draw(renderer: WebGLRenderer, camera: Camera, outlines: readonly ModelOutline[], view: ViewSize): void {
    const buffer = renderer.getDrawingBufferSize(new Vector2());
    for (const outline of outlines.filter(({ meshes, width }) => meshes.length > 0 && width > 0)) {
      this.drawMask(renderer, camera, outline.meshes, buffer);
      this.drawRing(renderer, camera, outline, { view, buffer });
    }
  }

  private drawMask(renderer: WebGLRenderer, camera: Camera, meshes: readonly Mesh[], buffer: Vector2): void {
    this.mask.setSize(buffer.x, buffer.y);
    const clearAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.mask);
    renderer.setClearAlpha(0);
    renderer.clear(true, false, false);
    for (const mesh of meshes) {
      // a menu line can name an NPC hidden in a stack, whose model RuneLite still outlines
      const { material, visible } = mesh;
      mesh.material = this.maskMaterial;
      mesh.visible = true;
      renderer.render(mesh, camera);
      mesh.material = material;
      mesh.visible = visible;
    }
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(clearAlpha);
  }

  private drawRing(
    renderer: WebGLRenderer,
    camera: Camera,
    { meshes, color, width, feather }: ModelOutline,
    { view, buffer }: { view: ViewSize; buffer: Vector2 },
  ): void {
    const { uniforms } = this.ringMaterial;
    uniforms.texel!.value.set(1 / buffer.x, 1 / buffer.y);
    uniforms.color!.value = [color.r / 255, color.g / 255, color.b / 255, color.a / 255];
    uniforms.width!.value = width;
    uniforms.faded!.value = (feather / MAX_FEATHER) * (width - 0.5);
    uniforms.ratio!.value = buffer.x / Math.max(view.width, 1);
    const area = screenArea(meshes, camera, view, width);
    if (area !== null) {
      // the ring's samples cost the most, so the shader runs only near the model
      renderer.setScissorTest(true);
      renderer.setScissor(area.x, view.height - area.y - area.height, area.width, area.height);
    }
    renderer.render(this.quad, this.quadCamera);
    renderer.setScissorTest(false);
  }
}

// the meshes' bounds in canvas pixels, grown by the outline's width, or null if any part is behind the camera
function screenArea(meshes: readonly Mesh[], camera: Camera, view: ViewSize, grow: number) {
  const box = new Box3();
  meshes.forEach((mesh) => box.expandByObject(mesh));
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
    toCanvas(
      new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
      camera,
      view,
    ),
  );
  if (corners.some((corner) => corner === null)) {
    return null;
  }
  const xs = corners.map((corner) => corner!.x);
  const ys = corners.map((corner) => corner!.y);
  const x = Math.floor(Math.min(...xs) - grow - 1);
  const y = Math.floor(Math.min(...ys) - grow - 1);
  return { x, y, width: Math.ceil(Math.max(...xs) + grow + 1) - x, height: Math.ceil(Math.max(...ys) + grow + 1) - y };
}
