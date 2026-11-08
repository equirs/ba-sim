import type { DisplayOptions } from "./view";

/** The RuneLite Camera plugin's options the 3D camera follows. */
export type CameraOptions = Pick<
  DisplayOptions,
  "invertYaw" | "invertPitch" | "expandInnerZoom" | "expandPitch" | "cameraSpeed" | "zoomSpeed"
>;

/** The camera options with the client's own behavior. */
export const DEFAULT_CAMERA_OPTIONS: CameraOptions = {
  invertYaw: false,
  invertPitch: false,
  expandInnerZoom: false,
  expandPitch: false,
  cameraSpeed: 1,
  zoomSpeed: 25,
};
