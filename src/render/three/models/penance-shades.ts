import type { BufferGeometry, Mesh } from "three";
import type { ClientColors } from "./client-colors";

/** The export's lit colors of a penance model for each wave, in packed HSL per drawn corner. */
export interface ExportedWaveColors {
  readonly hsl: readonly (readonly number[])[];
}

// the wave each mesh shows, as copies of a geometry share its user data
const shownWaves = new WeakMap<Mesh, number>();

/** Keeps each wave's colors with the model, as every wave's penance recolor the same model darker. */
export function addWaveColors(geometry: BufferGeometry, exported: ExportedWaveColors, palette: ClientColors): void {
  const waves = exported.hsl.map((corners) =>
    Float32Array.from(
      corners.flatMap((corner) => {
        const { r, g, b } = palette.color(corner);
        return [r, g, b];
      }),
    ),
  );
  geometry.userData.waveColors = waves;
}

/** Colors the penance mesh as the wave's penance, keeping each face's opacity. */
export function showWave(mesh: Mesh, wave: number): void {
  const colors = (mesh.geometry.userData.waveColors as readonly Float32Array[] | undefined)?.[wave - 1];
  if (colors === undefined || (shownWaves.get(mesh) ?? 1) === wave) {
    return;
  }
  const color = mesh.geometry.getAttribute("color");
  for (let corner = 0; corner < color.count; corner++) {
    color.setXYZ(corner, colors[corner * 3]!, colors[corner * 3 + 1]!, colors[corner * 3 + 2]!);
  }
  color.needsUpdate = true;
  shownWaves.set(mesh, wave);
}
