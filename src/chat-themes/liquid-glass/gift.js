const snowflake = new URL('./gift-snowflake.webp', import.meta.url).href;

// The seal and every envelope seam meet at (120, 83.2).
export function renderLiquidGiftDecoration() {
  return `<svg class="gift-envelope" viewBox="0 0 240 160" aria-hidden="true">
    <g class="gift-envelope-flap">
      <path class="gift-envelope-face" d="M6 9 L234 9 Q190 38 120 83.2 Q50 38 6 9Z"/>
      <path class="gift-envelope-seam" d="M6 9 Q50 38 120 83.2 Q190 38 234 9"/>
      <path class="gift-envelope-highlight" d="M5 8 Q49 37 120 82.2 Q191 37 235 8"/>
    </g>
  </svg><span class="gift-envelope-seal" aria-hidden="true"><img src="${snowflake}" alt="" draggable="false"><canvas class="gift-crystal-model"></canvas></span>`;
}
