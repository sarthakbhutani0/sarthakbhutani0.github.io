/**
 * Whether a visitor gets the moving cluster or the photo of it. What a visit found out is kept in
 * session storage: "photo" once the device turned out to be too slow. The browser tests write
 * "live", because they run on machines without a graphics card and still have to try the real thing.
 */
const KEY = "cluster";

/** What browsers call it when there is no graphics card and the processor has to do the drawing. */
const PRETENDERS = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function decided(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function keepPhoto() {
  try {
    sessionStorage.setItem(KEY, "photo");
  } catch {
    // Storage is switched off. The next page finds out again, which only takes a second.
  }
}

/** Asked before the scene's code is fetched, so nobody downloads something their device can't use. */
export function hasGraphicsCard(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // Browsers allow only a handful of these at a time.
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !PRETENDERS.test(name);
}
