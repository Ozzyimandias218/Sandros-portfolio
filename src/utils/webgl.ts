/**
 * WebGL capability and software-renderer detection utilities.
 * Detects SwiftShader / llvmpipe / WARP from the GPU renderer string (never
 * the user agent) so we only scale rendering cost on software WebGL while
 * keeping identical scene content, layout, and lighting balance.
 */

export interface WebGlCapabilities {
  supported: boolean;
  isSoftwareGl: boolean;
}

let cachedCapabilities: WebGlCapabilities | null = null;

export function getWebGlCapabilities(): WebGlCapabilities {
  if (cachedCapabilities) return cachedCapabilities;
  if (typeof document === 'undefined') {
    cachedCapabilities = { supported: false, isSoftwareGl: false };
    return cachedCapabilities;
  }

  const canvas = document.createElement('canvas');
  let gl: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  try {
    gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
  } catch {
    gl = null;
  }

  if (!gl) {
    cachedCapabilities = { supported: false, isSoftwareGl: false };
    return cachedCapabilities;
  }

  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const param = debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const rendererName = String(gl.getParameter(param) ?? '');
  const isSoftwareGl =
    /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);

  gl.getExtension('WEBGL_lose_context')?.loseContext();

  cachedCapabilities = { supported: true, isSoftwareGl };
  return cachedCapabilities;
}
