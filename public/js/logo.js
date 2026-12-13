/**
 * Custom Udyan Vigyan SVG Logo:
 * Combines a growing plant sprout, detailed botanical leaves, and an open educational book.
 */
window.UdyanLogo = {
  render({ darkBg = false, compact = false } = {}) {
    const primaryText = darkBg ? '#faf8f2' : '#14532d';
    const subText = darkBg ? '#bbf7d0' : '#4d6b57';
    const badgeBg = darkBg ? 'rgba(255,255,255,0.12)' : '#14532d';
    const bookFill = '#faf8f2';
    const stemStroke = '#86efac';
    const leafMain = '#22c55e';
    const leafLight = '#bbf7d0';

    return `
      <div class="uv-logo ${compact ? 'uv-logo-compact' : ''}">
        <svg class="uv-logo-mark" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect width="56" height="56" rx="14" fill="${badgeBg}" />
          <!-- Subtle circular halo -->
          <circle cx="28" cy="24" r="16" fill="rgba(134, 239, 172, 0.12)" />
          <!-- Open educational book base -->
          <path d="M12 36.5C17 33.8 22.8 34 28 37C33.2 34 39 33.8 44 36.5V43.5C39 40.9 33.2 41.1 28 44C22.8 41.1 17 40.9 12 43.5V36.5Z" fill="${bookFill}" />
          <path d="M28 37V44" stroke="#14532d" stroke-width="1.6" stroke-linecap="round" />
          <path d="M15.5 38.6C19 37.3 22.5 37.5 25.5 39" stroke="#86a789" stroke-width="1.2" stroke-linecap="round" />
          <path d="M40.5 38.6C37 37.3 33.5 37.5 30.5 39" stroke="#86a789" stroke-width="1.2" stroke-linecap="round" />
          <!-- Growing plant stem -->
          <path d="M28 36.5V16.5" stroke="${stemStroke}" stroke-width="2.6" stroke-linecap="round" />
          <!-- Left botanical leaf -->
          <path d="M28 28.5C19.5 28.5 15 23 16 15.5C23.5 15.5 28.5 20.5 28 28.5Z" fill="${leafMain}" />
          <path d="M18.5 18.5C22.2 21.2 25.2 24.4 27.6 28" stroke="#14532d" stroke-width="1.1" stroke-linecap="round" opacity="0.55" />
          <!-- Right botanical leaf -->
          <path d="M28 24.5C36 24.5 40.5 19.2 39.5 11.5C32 11.5 27.5 16.5 28 24.5Z" fill="${leafLight}" />
          <path d="M37 14.5C33.6 17.2 30.7 20.3 28.4 23.8" stroke="#14532d" stroke-width="1.1" stroke-linecap="round" opacity="0.5" />
          <!-- Central emerging bud -->
          <path d="M28 16.5C26.2 13.4 26.8 10.6 28 8.8C29.2 10.6 29.8 13.4 28 16.5Z" fill="#fde68a" />
        </svg>
        <div class="uv-logo-text">
          <span class="uv-logo-title" style="color:${primaryText}">UDYAN VIGYAN</span>
          <span class="uv-logo-sub" style="color:${subText}">By Harsh</span>
        </div>
      </div>
    `;
  },
};
