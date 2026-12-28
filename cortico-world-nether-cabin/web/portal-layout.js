// Shared layout, defaults, validation and pixel-craft SVG markup for the
// desktop Nether Portal prop and Wooden Cabin dimension.

export const PORTAL_STATES = [
  'idle',
  'entering',
  'awaiting',
  'cabin',
  'exiting',
  'stowing',
  'stowed',
  'recalling',
];

export const portalDefaults = {
  visible: false,
  x: 0.16,
  auto: false,
  cornerRift: true,
  hideTipShown: false,
};

export function patchPortal(patch, previous = portalDefaults) {
  const result = {
    visible: previous?.visible === true,
    x: Number.isFinite(previous?.x) ? clampPortalX(previous.x) : portalDefaults.x,
    auto: previous?.auto === true,
    cornerRift: previous?.cornerRift !== false,
    hideTipShown: previous?.hideTipShown === true,
  };
  if (!patch || typeof patch !== 'object') return result;
  if (typeof patch.visible === 'boolean') result.visible = patch.visible;
  if (Number.isFinite(patch.x)) result.x = clampPortalX(patch.x);
  if (typeof patch.auto === 'boolean') result.auto = patch.auto;
  if (typeof patch.cornerRift === 'boolean') result.cornerRift = patch.cornerRift;
  if (typeof patch.hideTipShown === 'boolean') result.hideTipShown = patch.hideTipShown;
  return result;
}

function clampPortalX(value) {
  return Math.round(Math.min(0.94, Math.max(0.06, value)) * 10000) / 10000;
}

/**
 * Horizontal touch threshold from a Nether Portal's center for a pet to physically
 * make contact with the portal vortex before stepping through.
 */
export function portalTouchRadius(portalWidth = 82, boxWidth = 96) {
  const pw = Number.isFinite(portalWidth) && portalWidth > 0 ? portalWidth : 82;
  const bw = Number.isFinite(boxWidth) && boxWidth > 0 ? boxWidth : 96;
  return Math.max(24, Math.min(46, Math.round(pw * 0.36 + bw * 0.14)));
}

/**
 * Returns true only when the pet's horizontal center is within physical touch
 * distance of the Nether Portal.
 */
export function isTouchingPortal(petX, portalX, portalWidth = 82, boxWidth = 96) {
  if (!Number.isFinite(petX) || !Number.isFinite(portalX)) return false;
  return Math.abs(petX - portalX) <= portalTouchRadius(portalWidth, boxWidth);
}

/**
 * Clamped walk destination right at the Nether Portal vortex center so every pet
 * walks all the way into physical contact with the doorway.
 */
export function portalTouchTarget(width, portalX, portalWidth = 82) {
  const w = Math.max(120, Number.isFinite(width) ? width : 1000);
  const pw = Number.isFinite(portalWidth) && portalWidth > 0 ? portalWidth : 82;
  const pad = Math.min(w * 0.45, Math.max(36, Math.round(pw * 0.45)));
  const px = Number.isFinite(portalX) ? portalX : w * 0.5;
  return Math.min(w - pad, Math.max(pad, px));
}

/**
 * Sort active roles by current horizontal distance to the portal (closest first).
 */
export function orderRolesByPortalDistance(roles = ['host', 'guest'], portalX = 0, bodies = {}) {
  const list = Array.isArray(roles) ? [...roles] : [];
  const distOf = (role) => {
    const x = bodies?.[role]?.layout?.x;
    return Number.isFinite(x) && Number.isFinite(portalX) ? Math.abs(x - portalX) : Number.POSITIVE_INFINITY;
  };
  return list.sort((a, b) => distOf(a) - distOf(b));
}

/**
 * Compute clean standing X and facing direction near the Nether Portal
 * so host and guest step cleanly into or out of the portal without overlapping.
 */
export function portalApproachTarget(width, portalX, role, roles = ['host', 'guest'], boxWidth = 96) {
  const pad = Math.max(36, boxWidth * 0.5 + 8);
  const clampedW = Math.max(pad * 2 + 10, width || 1000);
  const px = Math.min(clampedW - pad, Math.max(pad, portalX));
  const index = Math.max(0, roles.indexOf(role));
  const preferRight = px < clampedW * 0.5;
  const dir = roles.length <= 1 ? (preferRight ? 1 : -1) : (index === 0 ? (preferRight ? 1 : -1) : (preferRight ? -1 : 1));
  const offset = Math.max(46, Math.min(76, boxWidth * 0.62));
  let x = px + dir * offset;
  if (x < pad || x > clampedW - pad) x = px - dir * offset;
  x = Math.min(clampedW - pad, Math.max(pad, x));
  return { x, face: x <= px ? 1 : -1 };
}

/**
 * Crisp Minecraft-inspired pixel-craft obsidian Nether Portal SVG markup.
 */
export function createPortalSvgMarkup({ idPrefix = 'np' } = {}) {
  const p = String(idPrefix).replace(/[^a-zA-Z0-9_-]/g, '');
  return `<svg class="portal-svg" viewBox="0 0 88 112" shape-rendering="crispEdges" aria-hidden="true">
    <defs>
      <linearGradient id="${p}-vortex" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#581c87"/>
        <stop offset="35%" stop-color="#9333ea"/>
        <stop offset="70%" stop-color="#c084fc"/>
        <stop offset="100%" stop-color="#6b21a8"/>
      </linearGradient>
      <radialGradient id="${p}-glow" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#f5d0fe" stop-opacity=".92"/>
        <stop offset="55%" stop-color="#a855f7" stop-opacity=".55"/>
        <stop offset="100%" stop-color="#4c1d95" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- Portal vortex interior -->
    <g class="portal-vortex">
      <rect x="16" y="16" width="56" height="80" fill="url(#${p}-vortex)"/>
      <rect x="20" y="20" width="48" height="72" fill="url(#${p}-glow)"/>
      <rect class="pv-tile a" x="20" y="22" width="12" height="14" fill="#d8b4fe" opacity=".46"/>
      <rect class="pv-tile b" x="44" y="34" width="16" height="16" fill="#f0abfc" opacity=".42"/>
      <rect class="pv-tile c" x="26" y="54" width="16" height="18" fill="#c084fc" opacity=".52"/>
      <rect class="pv-tile d" x="48" y="66" width="14" height="16" fill="#e879f9" opacity=".38"/>
      <rect class="pv-tile a" x="34" y="24" width="10" height="10" fill="#7e22ce" opacity=".55"/>
      <rect class="pv-tile c" x="36" y="74" width="14" height="12" fill="#581c87" opacity=".48"/>
    </g>
    <!-- Pixel obsidian frame (5x7 block style) -->
    <g class="portal-frame">
      <!-- Outer dark obsidian frame with hollow vortex cutout -->
      <path fill-rule="evenodd" d="M8 0H80V8H88V104H80V112H8V104H0V8H8ZM16 16V96H72V16Z" fill="#140d22"/>
      <!-- Mid obsidian blocks -->
      <rect x="8" y="4" width="72" height="12" fill="#23173a"/>
      <rect x="8" y="96" width="72" height="12" fill="#23173a"/>
      <rect x="4" y="16" width="12" height="80" fill="#23173a"/>
      <rect x="72" y="16" width="12" height="80" fill="#23173a"/>
      <!-- Block bevel highlights & purple veins -->
      <rect x="12" y="6" width="12" height="4" fill="#3a265e"/>
      <rect x="34" y="8" width="16" height="4" fill="#4c3278"/>
      <rect x="60" y="6" width="12" height="4" fill="#3a265e"/>
      <rect x="6" y="22" width="4" height="14" fill="#3a265e"/>
      <rect x="8" y="48" width="4" height="12" fill="#5b3b8c"/>
      <rect x="6" y="72" width="4" height="14" fill="#3a265e"/>
      <rect x="76" y="26" width="4" height="14" fill="#4c3278"/>
      <rect x="74" y="56" width="4" height="14" fill="#3a265e"/>
      <rect x="76" y="80" width="4" height="10" fill="#5b3b8c"/>
      <rect x="16" y="100" width="16" height="4" fill="#3a265e"/>
      <rect x="46" y="98" width="18" height="4" fill="#4c3278"/>
      <!-- Inner rim shadow -->
      <rect x="16" y="16" width="56" height="3" fill="#0d0818" opacity=".65"/>
      <rect x="16" y="16" width="3" height="80" fill="#0d0818" opacity=".55"/>
      <rect x="69" y="16" width="3" height="80" fill="#a855f7" opacity=".35"/>
      <rect x="16" y="93" width="56" height="3" fill="#c084fc" opacity=".35"/>
    </g>
    <!-- Floating violet pixel sparks -->
    <g class="portal-sparks">
      <rect class="ps-1" x="24" y="30" width="4" height="4" fill="#fae8ff"/>
      <rect class="ps-2" x="58" y="48" width="4" height="4" fill="#e879f9"/>
      <rect class="ps-3" x="38" y="70" width="4" height="4" fill="#f5d0fe"/>
      <rect class="ps-4" x="52" y="26" width="3" height="3" fill="#d8b4fe"/>
    </g>
  </svg>`;
}
