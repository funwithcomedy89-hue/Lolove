(() => {
  'use strict';

  /* =======================================================================
     1. SECURITY & SANITIZATION UTILITIES
     ======================================================================= */
  const SAFE_INTERNAL_PREFIXES = ['blob:', 'data:image/svg+xml', 'data:image/png'];

  function sanitizeUrl(url, allowInternal = false) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text')) {
      return '';
    }
    if (allowInternal && SAFE_INTERNAL_PREFIXES.some((p) => lower.startsWith(p))) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') return parsed.href;
    } catch (_) {
      return '';
    }
    return '';
  }

  const _entityParser = document.createElement('textarea');
  function decodeEntities(str) {
    if (typeof str !== 'string') return '';
    _entityParser.innerHTML = str;
    return _entityParser.value.trim();
  }

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  function safeJsonParse(rawText) {
    try {
      return JSON.parse(rawText, (key, value) => {
        if (FORBIDDEN_KEYS.has(key)) return undefined;
        return value;
      });
    } catch (_) {
      return null;
    }
  }

  function sanitizeTrackRecord(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const source = ['saavn', 'yt', 'audius', 'radio', 'local'].includes(obj.source)
      ? obj.source
      : (obj.isRadio ? 'radio' : obj.isLocal ? 'local' : (String(obj.id || '').startsWith('yt_') ? 'yt' : 'saavn'));
    const videoId = typeof obj.videoId === 'string' ? obj.videoId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) : '';
    const streamUrl = sanitizeUrl(obj.streamUrl, Boolean(obj.isLocal));

    // Allow YT/Piped tracks to persist even without a live streamUrl (resolved fresh on play)
    if (!streamUrl && !(source === 'yt' && videoId)) return null;

    const artwork = sanitizeUrl(obj.artwork, true) || FALLBACK_ART;
    const urls = {};
    if (obj.urls && typeof obj.urls === 'object') {
      ['320', '160', '96'].forEach((k) => {
        const clean = sanitizeUrl(obj.urls[k], false);
        if (clean) urls[k] = clean;
      });
    }
    return {
      id: String(obj.id || `trk_${Math.random().toString(36).slice(2, 9)}`).slice(0, 80),
      rawId: String(obj.rawId || '').slice(0, 60),
      videoId,
      source,
      title: String(obj.title || 'Untitled').slice(0, 140),
      artist: String(obj.artist || 'Unknown Artist').slice(0, 140),
      album: String(obj.album || 'NOIR PRO').slice(0, 140),
      language: String(obj.language || '').slice(0, 24),
      year: String(obj.year || '').slice(0, 8),
      playCount: Number.isFinite(Number(obj.playCount)) ? Math.max(0, Number(obj.playCount)) : 0,
      duration: Number.isFinite(Number(obj.duration)) && Number(obj.duration) >= 0 ? Math.min(86400, Math.floor(Number(obj.duration))) : 0,
      artwork,
      streamUrl: source === 'yt' ? '' : streamUrl,
      urls,
      quality: String(obj.quality || (obj.isRadio ? 'LIVE' : source === 'yt' ? 'HD' : '320K')).slice(0, 16),
      isRadio: Boolean(obj.isRadio),
      isLocal: Boolean(obj.isLocal),
      country: String(obj.country || '').slice(0, 24),
      bitrate: Number.isFinite(Number(obj.bitrate)) ? Math.min(2000, Math.max(0, Number(obj.bitrate))) : 0,
    };
  }

  /* =======================================================================
     2. CUSTOM INLINE SVG ICONS & PWA SERVICE WORKER HOOKUP
     ======================================================================= */
  const BRAND_SVG = `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" aria-hidden="true">
    <circle cx="16" cy="16" r="11.2" stroke="rgba(255,255,255,0.16)" stroke-width="1.4"/>
    <path d="M 6.8 9.6 A 11.2 11.2 0 0 1 26.15 11.27" stroke="#F4F4F6" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="10.8" y="13.2" width="2.1" height="5.6" rx="1.05" fill="#F4F4F6" opacity="0.7"/>
    <rect x="14.95" y="10" width="2.1" height="12" rx="1.05" fill="#F4F4F6"/>
    <rect x="19.1" y="12.2" width="2.1" height="7.6" rx="1.05" fill="#F4F4F6" opacity="0.82"/>
    <circle cx="26.15" cy="11.27" r="1.65" fill="#DAA24E"/>
  </svg>`;

  const FALLBACK_ART = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
      <defs><radialGradient id="g" cx="50%" cy="35%" r="72%"><stop offset="0%" stop-color="#1E1E26"/><stop offset="100%" stop-color="#070709"/></radialGradient></defs>
      <rect width="300" height="300" fill="url(#g)"/>
      <circle cx="150" cy="150" r="80" fill="none" stroke="#F4F4F6" stroke-opacity="0.2" stroke-width="4"/>
      <circle cx="150" cy="150" r="44" fill="none" stroke="#F4F4F6" stroke-opacity="0.12" stroke-width="2" stroke-dasharray="8 6"/>
      <circle cx="150" cy="150" r="15" fill="#F4F4F6" fill-opacity="0.78"/>
      <circle cx="150" cy="150" r="5" fill="#050506"/>
    </svg>`
  );

  const ICONS = {
    search: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7.5"/><path d="m20 20-3.6-3.6"/></svg>`,
    close: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    shield: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    'shield-on': `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    download: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>`,
    upload: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>`,
    home: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>`,
    radio: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4m8.4 0a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2m14.2 0a10 10 0 0 1 0 14.2"/></svg>`,
    library: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5V4.5m5 15V4.5m5 15V4.5l6 15"/></svg>`,
    folder: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
    heart: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.4 4.9a5.4 5.4 0 0 0-7.6 0L12 5.7l-.8-.8a5.4 5.4 0 0 0-7.6 7.6l.8.8L12 21l7.6-7.7.8-.8a5.4 5.4 0 0 0 0-7.6z"/></svg>`,
    'heart-fill': `<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20.4 4.9a5.4 5.4 0 0 0-7.6 0L12 5.7l-.8-.8a5.4 5.4 0 0 0-7.6 7.6l.8.8L12 21l7.6-7.7.8-.8a5.4 5.4 0 0 0 0-7.6z"/></svg>`,
    plus: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    queue: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h8"/><polygon points="16,13 21,16 16,19" fill="currentColor" stroke="none"/></svg>`,
    trash: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 5v6m4-6v6"/></svg>`,
    moon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    spark: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M6.3 6.3l2.1 2.1m7.2 7.2 2.1 2.1m0-11.4-2.1 2.1m-7.2 7.2-2.1 2.1"/></svg>`,
    'play-xs': `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>`,
    play: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="transform:translateX(1px)"><polygon points="6,4 20,12 6,20"/></svg>`,
    pause: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/></svg>`,
    'play-lg': `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" style="transform:translateX(1.5px)"><polygon points="6,4 20,12 6,20"/></svg>`,
    'pause-lg': `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="4" width="4.5" height="16" rx="1.4"/><rect x="14" y="4" width="4.5" height="16" rx="1.4"/></svg>`,
    next: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="17.5" y="5" width="2.3" height="14" rx="1"/><polygon points="5,5 16,12 5,19"/></svg>`,
    'prev-lg': `<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><rect x="4.2" y="5" width="2.3" height="14" rx="1"/><polygon points="19,5 8,12 19,19"/></svg>`,
    'next-lg': `<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><rect x="17.5" y="5" width="2.3" height="14" rx="1"/><polygon points="5,5 16,12 5,19"/></svg>`,
    shuffle: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3m0 13v5h-5m-1-6 6 6M4 4l5 5"/></svg>`,
    repeat: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4m14-1v2a4 4 0 0 1-4 4H3"/></svg>`,
    'repeat-one': `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4m14-1v2a4 4 0 0 1-4 4H3"/><text x="10.2" y="15.2" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">1</text></svg>`,
    'chevron-down': `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    'chevron-left': `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
    'arrow-up': `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m18 15-6-6-6 6"/></svg>`,
    'arrow-down': `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>`,
    vol: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9.5 9.5 0 0 1 0 14"/></svg>`,
    mute: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="m22 9-6 6m0-6 6 6"/></svg>`,
    m_night: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`,
    m_star: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>`,
    m_focus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>`,
    m_heart: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.4 4.9a5.4 5.4 0 0 0-7.6 0L12 5.7l-.8-.8a5.4 5.4 0 0 0-7.6 7.6L12 21l8.4-8.5a5.4 5.4 0 0 0 0-7.6z"/></svg>`,
    m_crown: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m2 17 2-10 5 4 3-6 3 6 5-4 2 10H2z"/></svg>`,
    m_bolt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    m_disc: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>`,
    m_road: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19 9 5m11 14L15 5m-3 2v3m0 4v4"/></svg>`,
    m_mic: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/></svg>`,
    m_rain: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 10h-1.3A7 7 0 1 0 7 15h11a4 4 0 0 0 0-8zM8 19v2m4-2v2m4-2v2"/></svg>`,
    m_globe: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg>`,
    m_soul: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
    m_indie: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5"/></svg>`,
    m_tape: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2.5"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/></svg>`,
    m_wave: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12h3l2-6 4 12 3-8 2 2h6"/></svg>`,
    m_party: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v4m0 12v4M4.9 4.9l2.8 2.8m8.6 8.6 2.8 2.8M2 12h4m12 0h4M4.9 19.1l2.8-2.8m8.6-8.6 2.8-2.8"/></svg>`,
  };

  function hydrateStaticIcons() {
    document.getElementById('brand-logo-slot').innerHTML = BRAND_SVG;
    document.getElementById('modal-install-icon').innerHTML = BRAND_SVG;
    document.querySelectorAll('.ico').forEach((el) => {
      const name = el.getAttribute('data-ico');
      if (ICONS[name]) el.innerHTML = ICONS[name];
    });
  }

  let deferredInstallPrompt = null;

  function initPWA() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
    try {
      const apple = document.createElement('link');
      apple.rel = 'apple-touch-icon';
      apple.href = './icon.svg';
      document.head.appendChild(apple);
    } catch (_) {}
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });
/* =======================================================================
     3. CATALOG CONSTANTS (16 MULTI-QUERY MOODS, MIRRORS, RADIO, EQ)
     ======================================================================= */
  // Every mood uses 3 short, crisp queries fetched in parallel & interleaved so 100% of moods return original full songs
  const MOODS = [
    { id: 'late-night',  name: 'Late Night',     rgb: '110, 145, 220', icon: 'm_night', queries: ['Anuv Jain', 'Vishal Mishra', 'Raataan Lambiyan'] },
    { id: 'bollywood',   name: 'Bollywood Hits', rgb: '218, 162, 78',  icon: 'm_star',  queries: ['Arijit Singh', 'Pritam', 'Shreya Ghoshal'] },
    { id: 'deep-focus',  name: 'Deep Focus',     rgb: '64, 175, 146',  icon: 'm_focus', queries: ['Ludovico Einaudi', 'Hans Zimmer', 'Lofi Girl'] },
    { id: 'heartbreak',  name: 'Heartbreak',     rgb: '196, 78, 96',   icon: 'm_heart', queries: ['Channa Mereya', 'Atif Aslam', 'B Praak'] },
    { id: 'punjabi',     name: 'Punjabi Vibe',   rgb: '214, 178, 86',  icon: 'm_crown', queries: ['Karan Aujla', 'Diljit Dosanjh', 'AP Dhillon'] },
    { id: 'gym-energy',  name: 'Gym & Energy',   rgb: '214, 102, 74',  icon: 'm_bolt',  queries: ['Sidhu Moose Wala', 'Eminem', 'Raftaar'] },
    { id: '90s-retro',   name: '90s Retro',      rgb: '196, 138, 88',  icon: 'm_disc',  queries: ['Kumar Sanu', 'Udit Narayan', 'Alka Yagnik'] },
    { id: 'long-drive',  name: 'Long Drive',     rgb: '74, 162, 196',  icon: 'm_road',  queries: ['Ilahi', 'Prateek Kuhad', 'Mohit Chauhan'] },
    { id: 'desi-hiphop', name: 'Desi Hip-Hop',   rgb: '216, 118, 66',  icon: 'm_mic',   queries: ['Seedhe Maut', 'KR$NA', 'DIVINE'] },
    { id: 'rain-chai',   name: 'Rain & Chai',    rgb: '88, 168, 126',  icon: 'm_rain',  queries: ['Lucky Ali', 'A.R. Rahman', 'Baarish'] },
    { id: 'global-pop',  name: 'Global Pop',     rgb: '134, 126, 206', icon: 'm_globe', queries: ['Ed Sheeran', 'The Weeknd', 'Billie Eilish'] },
    { id: 'sufi-soul',   name: 'Sufi & Soul',    rgb: '188, 126, 78',  icon: 'm_soul',  queries: ['Kun Faya Kun', 'Rahat Fateh Ali Khan', 'Nusrat Fateh Ali Khan'] },
    { id: 'indie-india', name: 'Indie India',    rgb: '112, 186, 168', icon: 'm_indie', queries: ['The Local Train', 'Ritviz', 'Bharat Chauhan'] },
    { id: '2000s-gold',  name: '2000s Gold',     rgb: '204, 152, 92',  icon: 'm_tape',  queries: ['KK', 'Sonu Nigam', 'Shaan'] },
    { id: 'phonk-bass',  name: 'Phonk & Bass',   rgb: '198, 92, 118',  icon: 'm_wave',  queries: ['Kordhell', 'DVRST', 'Interworld'] },
    { id: 'party-club',  name: 'Party & Club',   rgb: '220, 132, 72',  icon: 'm_party', queries: ['Yo Yo Honey Singh', 'Badshah', 'Jubin Nautiyal'] },
  ];

  const DEFAULT_CHIPS = ['Ed Sheeran', 'Arijit Singh', 'Karan Aujla', 'The Weeknd', 'KK', 'Seedhe Maut', 'Coldplay', 'Pritam'];

  const RADIO_GENRES = [
    { id: 'bollywood', label: 'Bollywood',        params: 'tag=bollywood' },
    { id: 'hindi',     label: 'Hindi Retro',      params: 'tag=hindi' },
    { id: 'punjabi',   label: 'Punjabi',          params: 'tag=punjabi' },
    { id: 'lofi',      label: 'Lofi 24/7',        params: 'tag=lofi' },
    { id: 'pop',       label: 'English Pop',      params: 'tag=pop' },
    { id: 'chill',     label: 'Chill',            params: 'tag=chillout' },
    { id: 'hiphop',    label: 'Hip-Hop',          params: 'tag=hiphop' },
    { id: 'sufi',      label: 'Sufi & Classical', params: 'tag=indian' },
    { id: 'favs',      label: 'Favourites',       isFavFilter: true },
  ];

  const BUILTIN_RADIOS = [
    { id: 'rad_groove',   title: 'Groove Salad',     artist: 'Chill & Downtempo · 24/7',   streamUrl: 'https://ice2.somafm.com/groovesalad-128-mp3', artwork: '', isRadio: true, source: 'radio', quality: 'LIVE', country: 'US', bitrate: 128 },
    { id: 'rad_night',    title: 'Nightride FM',     artist: 'Night Drive Synth · 24/7',   streamUrl: 'https://stream.nightride.fm/nightride.m4a',   artwork: '', isRadio: true, source: 'radio', quality: 'LIVE', country: 'GL', bitrate: 192 },
    { id: 'rad_chill',    title: 'Chillsynth FM',    artist: 'Late Night Lofi · 24/7',     streamUrl: 'https://stream.nightride.fm/chillsynth.m4a',  artwork: '', isRadio: true, source: 'radio', quality: 'LIVE', country: 'GL', bitrate: 192 },
    { id: 'rad_lush',     title: 'SomaFM Lush',      artist: 'Mellow Vocals & Electronic', streamUrl: 'https://ice2.somafm.com/lush-128-mp3',        artwork: '', isRadio: true, source: 'radio', quality: 'LIVE', country: 'US', bitrate: 128 },
    { id: 'rad_indie',    title: 'Indie Pop Rocks!', artist: 'Alternative & Indie Hits',   streamUrl: 'https://ice2.somafm.com/indiepop-128-mp3',    artwork: '', isRadio: true, source: 'radio', quality: 'LIVE', country: 'US', bitrate: 128 },
    { id: 'rad_drone',    title: 'Drone Zone',       artist: 'Deep Focus Ambient Space',   streamUrl: 'https://ice2.somafm.com/dronezone-128-mp3',   artwork: '', isRadio: true, source: 'radio', quality: 'LIVE', country: 'US', bitrate: 128 },
  ];

  const EQ_BANDS = [
    { freq: 60,    label: '60 Hz',   type: 'lowshelf' },
    { freq: 230,   label: '230 Hz',  type: 'peaking' },
    { freq: 910,   label: '910 Hz',  type: 'peaking' },
    { freq: 3600,  label: '3.6 kHz', type: 'peaking' },
    { freq: 14000, label: '14 kHz',  type: 'highshelf' },
  ];

  const EQ_PRESETS = {
    flat:   [0, 0, 0, 0, 0],
    bass:   [7, 4, -1, 1, 2],
    vocal:  [-2, 1, 5, 4, 1],
    night:  [4, 2, -2, -3, -5],
    studio: [2, 0, 1, 3, 2],
  };

  const SAAVN_MIRRORS = [
    'https://saavn.sumit.co/api',
    'https://saavn.dev/api',
    'https://jiosaavn-api-privatecvc2.vercel.app/api',
    'https://jiosaavn-api-2-harsh-patel.vercel.app/api',
  ];

  const PIPED_MIRRORS = [
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://api.piped.private.coffee',
    'https://pipedapi.leptons.xyz',
    'https://pipedapi.drgns.space',
  ];

  const INVIDIOUS_MIRRORS = [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://yewtu.be',
  ];

  const RADIO_MIRRORS = [
    'https://de1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://all.api.radio-browser.info',
  ];

  // Hard & soft spam keywords used by Anti-Fake Ranking Engine
  const HARD_SPAM_TERMS = [
    'karaoke', 'ringtone', '8d audio', '8d song', 'chipmunk', 'whatsapp status',
    'tiktok', 'made famous by', 'tribute to', 'parody', 'reaction', 'tutorial',
    'guitar lesson', 'piano tutorial', 'full album jukebox', 'nonstop jukebox',
  ];
  const SOFT_SPAM_TERMS = [
    'slowed', 'reverb', 'sped up', 'nightcore', 'cover', 'mashup', 'dj remix',
    'lofi flip', 'status', 'instrumental', 'lo-fi version', 'lofi version',
  ];

  /* =======================================================================
     4. APPLICATION STATE & STORAGE (WITH INCOGNITO PRIVACY GUARD)
     ======================================================================= */
  const STORAGE_KEY = 'noir_pro_state_v1';
  const QUERY_CACHE_TTL = 5 * 60 * 1000;
  const YT_STREAM_TTL = 20 * 60 * 1000;
  const queryCache = new Map();
  const ytStreamCache = new Map();
  const corsBlockedHosts = new Set();
  const sessionPlayedIds = new Set();

  const state = {
    activeTab: 'home',
    libSubTab: 'liked',
    activeFsPanel: 'deck',
    moodsExpanded: false,
    activeMoodId: null,
    activeRadioGenre: 'bollywood',
    incognito: false,
    preferredQuality: '320',
    smartAutoplay: true,
    fastestSaavnMirror: null,
    fastestPipedMirror: null,
    fastestInvMirror: null,
    audiusHost: 'https://discoveryprovider.audius.co',
    homeTracks: [],
    homeRadios: [...BUILTIN_RADIOS],
    radioStations: [...BUILTIN_RADIOS],
    likedSongs: [],
    favRadios: [],
    recentTracks: [],
    recentSearches: [],
    playlists: [],
    openPlaylistId: null,
    localTracks: [],
    queue: [],
    queueIndex: -1,
    currentTrack: null,
    isPlaying: false,
    isSeeking: false,
    activeMode: 'direct',
    shuffle: false,
    repeat: 'off',
    speed: 1,
    volume: 0.9,
    muted: false,
    eqGains: [0, 0, 0, 0, 0],
    bassBoost: false,
    ambientMode: 'off',
    ambientVol: 0.38,
    sleepMode: 'off',
    sleepSec: 0,
    sleepInterval: null,
    lyrics: { trackId: null, synced: [], plain: '', loading: false, activeIdx: -1 },
    accentRgb: '218, 162, 78',
    streamRetryStep: 0,
    autoplayBusy: false,
    playReqId: 0,
  };

  function loadPersistedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = safeJsonParse(raw);
      if (!data || typeof data !== 'object') return;
      if (Array.isArray(data.likedSongs)) state.likedSongs = data.likedSongs.map(sanitizeTrackRecord).filter(Boolean).slice(0, 500);
      if (Array.isArray(data.favRadios)) state.favRadios = data.favRadios.map(sanitizeTrackRecord).filter(Boolean).slice(0, 200);
      if (Array.isArray(data.recentTracks)) state.recentTracks = data.recentTracks.map(sanitizeTrackRecord).filter(Boolean).slice(0, 50);
      if (Array.isArray(data.recentSearches)) state.recentSearches = data.recentSearches.filter((s) => typeof s === 'string').map((s) => s.trim().slice(0, 50)).filter(Boolean).slice(0, 10);
      if (Array.isArray(data.playlists)) {
        state.playlists = data.playlists
          .filter((p) => p && typeof p === 'object' && typeof p.name === 'string')
          .slice(0, 50)
          .map((p) => ({
            id: String(p.id || `pl_${Math.random().toString(36).slice(2, 8)}`).slice(0, 40),
            name: p.name.trim().slice(0, 48) || 'Playlist',
            tracks: Array.isArray(p.tracks) ? p.tracks.map(sanitizeTrackRecord).filter(Boolean).slice(0, 300) : [],
          }));
      }
      if (['320', '160', '96'].includes(data.preferredQuality)) state.preferredQuality = data.preferredQuality;
      if (typeof data.smartAutoplay === 'boolean') state.smartAutoplay = data.smartAutoplay;
    } catch (_) {}
  }

  function persistState(includeHistory = true) {
    try {
      const existing = safeJsonParse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
      const stripVolatile = (t) => (t.source === 'yt' ? { ...t, streamUrl: '', relatedPiped: undefined } : t);
      const payload = {
        likedSongs: state.likedSongs.filter((t) => !t.isLocal).map(stripVolatile),
        favRadios: state.favRadios,
        playlists: state.playlists.map((p) => ({ id: p.id, name: p.name, tracks: p.tracks.filter((t) => !t.isLocal).map(stripVolatile) })),
        preferredQuality: state.preferredQuality,
        smartAutoplay: state.smartAutoplay,
        recentTracks: state.incognito ? (existing.recentTracks || []) : (includeHistory ? state.recentTracks.filter((t) => !t.isLocal).map(stripVolatile) : (existing.recentTracks || [])),
        recentSearches: state.incognito ? (existing.recentSearches || []) : (includeHistory ? state.recentSearches : (existing.recentSearches || [])),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function setAccentRgb(rgb) {
    if (!rgb) return;
    state.accentRgb = rgb;
    document.documentElement.style.setProperty('--accent-rgb', rgb);
  }

  function showToast(msg) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast-pill px-4 py-2 rounded-full bg-elevated/95 backdrop-blur-md hairline shadow-2xl text-xs font-medium text-ink text-center';
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'opacity 0.2s, transform 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 2500);
  }

  function extractDominantColorFromArt(url) {
    if (!url || !url.startsWith('https://')) return;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 16;
          c.height = 16;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, 16, 16);
          const data = ctx.getImageData(0, 0, 16, 16).data;
          let r = 0, g = 0, b = 0, count = 0;
          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            if (lum > 28 && lum < 225) {
              r += data[i];
              g += data[i + 1];
              b += data[i + 2];
              count++;
            }
          }
          if (count > 0) {
            r = Math.round((r / count) * 0.78 + 42);
            g = Math.round((g / count) * 0.78 + 42);
            b = Math.round((b / count) * 0.78 + 42);
            setAccentRgb(`${Math.min(230, r)}, ${Math.min(230, g)}, ${Math.min(230, b)}`);
          }
        } catch (_) {}
      };
      img.src = url;
    } catch (_) {}
  }
/* =======================================================================
     5. WEB AUDIO API PIPELINE (5-BAND EQ + FFT + AMBIENT LAYER SYNTH)
     ======================================================================= */
  const audioCors = document.getElementById('audio-cors');
  const audioDirect = document.getElementById('audio-direct');

  let audioCtx = null;
  let corsMediaNode = null;
  let eqNodes = [];
  let bassBoostNode = null;
  let masterGain = null;
  let analyser = null;
  let fftData = null;

  let ambientBus = null;
  let activeAmbientNodes = [];

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();

      eqNodes = EQ_BANDS.map((b, i) => {
        const f = audioCtx.createBiquadFilter();
        f.type = b.type;
        f.frequency.value = b.freq;
        f.Q.value = 1.1;
        f.gain.value = state.eqGains[i];
        return f;
      });

      bassBoostNode = audioCtx.createBiquadFilter();
      bassBoostNode.type = 'lowshelf';
      bassBoostNode.frequency.value = 85;
      bassBoostNode.gain.value = state.bassBoost ? 6 : 0;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = state.muted ? 0 : state.volume;

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      fftData = new Uint8Array(analyser.frequencyBinCount);

      for (let i = 0; i < eqNodes.length - 1; i++) {
        eqNodes[i].connect(eqNodes[i + 1]);
      }
      eqNodes[eqNodes.length - 1].connect(bassBoostNode);
      bassBoostNode.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(audioCtx.destination);

      ambientBus = audioCtx.createGain();
      ambientBus.gain.value = state.ambientVol * 0.45;
      ambientBus.connect(analyser);
    }

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function connectCorsAudioToGraph() {
    const ctx = ensureAudioContext();
    if (!ctx || corsMediaNode) return;
    try {
      corsMediaNode = ctx.createMediaElementSource(audioCors);
      corsMediaNode.connect(eqNodes[0]);
    } catch (_) {}
  }

  function syncWebAudioEQ() {
    if (!audioCtx || eqNodes.length === 0) return;
    const now = audioCtx.currentTime;
    eqNodes.forEach((node, idx) => {
      node.gain.setTargetAtTime(state.eqGains[idx], now, 0.04);
    });
    if (bassBoostNode) {
      bassBoostNode.gain.setTargetAtTime(state.bassBoost ? 6 : 0, now, 0.04);
    }
  }

  function stopAmbientSynthNodes() {
    activeAmbientNodes.forEach((n) => {
      try { if (typeof n.stop === 'function') n.stop(); } catch (_) {}
      try { n.disconnect(); } catch (_) {}
    });
    activeAmbientNodes = [];
  }

  function setAmbientLayer(mode) {
    state.ambientMode = mode;
    stopAmbientSynthNodes();

    const dot = document.getElementById('ambient-active-dot');
    document.querySelectorAll('.amb-btn').forEach((btn) => {
      const active = btn.getAttribute('data-amb') === mode;
      btn.className = active
        ? 'amb-btn py-2 rounded-xl bg-elevated accent-ring hairline text-ink'
        : 'amb-btn py-2 rounded-xl bg-obsidian hairline text-silver hover:text-ink';
    });

    if (mode === 'off') {
      dot.className = 'w-2 h-2 rounded-full bg-silver/30';
      return;
    }

    const ctx = ensureAudioContext();
    if (!ctx || !ambientBus) return;
    dot.className = 'w-2 h-2 rounded-full bg-emerald-400 live-dot';
    ambientBus.gain.setTargetAtTime(state.ambientVol * 0.48, ctx.currentTime, 0.2);

    if (mode === 'rain') {
      const len = ctx.sampleRate * 4;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.03 * w) / 1.03;
        ch[i] = last * 3.1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.45;

      src.connect(bp);
      bp.connect(ambientBus);
      src.start();
      activeAmbientNodes.push(src, bp);
    } else if (mode === 'vinyl') {
      const len = ctx.sampleRate * 4;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.015 * w) / 1.015;
        const pop = Math.random() > 0.9993 ? (Math.random() * 0.7 - 0.35) : 0;
        ch[i] = last * 1.1 + pop;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 340;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3800;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(ambientBus);
      src.start();
      activeAmbientNodes.push(src, hp, lp);
    } else if (mode === 'drone') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      lp.Q.value = 0.8;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.08;
      lfoGain.gain.value = 130;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();

      const subGain = ctx.createGain();
      subGain.gain.value = 0.14;
      const freqs = [130.81, 196.0, 246.94, 293.66];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 4;
        osc.connect(subGain);
        osc.start();
        activeAmbientNodes.push(osc);
      });
      subGain.connect(lp);
      lp.connect(ambientBus);
      activeAmbientNodes.push(lfo, lfoGain, subGain, lp);
    }
    showToast(`Ambient layer: ${mode.charAt(0).toUpperCase() + mode.slice(1)}`);
  }
/* =======================================================================
     6. 4-SOURCE FULL-SONG ENGINE (JIOSAAVN + PIPED/INVIDIOUS YT MUSIC + LYRIC RESOLVER + AUDIUS)
     ======================================================================= */
  let activeSearchAbort = null;

  async function fetchJsonWithTimeout(url, timeoutMs = 4800, externalSignal = null) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    if (externalSignal) {
      if (externalSignal.aborted) { clearTimeout(timer); throw new DOMException('Aborted', 'AbortError'); }
      externalSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    try {
      const res = await fetch(url, { signal: ctrl.signal, referrerPolicy: 'no-referrer' });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    }
  }

  /* ---- Anti-Fake & Relevance Ranking Engine ---- */
  function normalizeCompareKey(title, artist) {
    const cleanT = String(title || '')
      .toLowerCase()
      .replace(/\(official.*?\)|\[official.*?\]|\(audio\)|\[audio\]|\(lyric.*?\)|\(from.*?\)/gi, '')
      .replace(/[^a-z0-9]/g, '');
    const cleanA = String(artist || '').toLowerCase().split(',')[0].replace(/\s*-\s*topic/i, '').replace(/[^a-z0-9]/g, '');
    return `${cleanT}|${cleanA}`;
  }

  function tokenize(str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
  }

  function isHardSpam(track, qLower) {
    const hay = `${track.title} ${track.artist} ${track.album}`.toLowerCase();
    for (const term of HARD_SPAM_TERMS) {
      if (hay.includes(term) && !qLower.includes(term.split(' ')[0])) return true;
    }
    if (track.duration > 0) {
      if (track.duration < 75 && !qLower.includes('intro') && !qLower.includes('interlude')) return true;
      if (track.duration > 720 && !qLower.includes('jukebox') && !qLower.includes('mix') && !qLower.includes('set') && !qLower.includes('qawwali')) return true;
    }
    return false;
  }

  function scoreTrackRelevance(track, query) {
    const qLower = String(query || '').toLowerCase().trim();
    const titleLow = String(track.title || '').toLowerCase();
    const artistLow = String(track.artist || '').toLowerCase();
    const combined = `${titleLow} ${artistLow} ${String(track.album || '').toLowerCase()}`;
    let score = 0;

    if (qLower) {
      if (titleLow === qLower) score += 110;
      else if (titleLow.startsWith(qLower)) score += 75;
      else if (titleLow.includes(qLower)) score += 50;

      if (artistLow === qLower || artistLow.startsWith(qLower)) score += 65;
      else if (artistLow.includes(qLower)) score += 45;

      const tokens = tokenize(qLower);
      if (tokens.length > 0) {
        let hits = 0;
        tokens.forEach((tok) => { if (combined.includes(tok)) hits += 1; });
        const ratio = hits / tokens.length;
        score += ratio * 55;
        if (hits === tokens.length) score += 28;
      }
    }

    // Soft spam penalty unless user explicitly requested it
    for (const term of SOFT_SPAM_TERMS) {
      if (combined.includes(term) && !qLower.includes(term.split(' ')[0])) {
        score -= 65;
      }
    }

    // Authenticity & quality boosts
    if (track.source === 'saavn') {
      score += 18; // Direct instant 320kbps studio stream
      if (track.playCount > 0) score += Math.min(30, Math.log10(track.playCount + 1) * 4.2);
    } else if (track.source === 'yt') {
      if (track.verifiedChannel) score += 26;
      if (track.isTopicOrMusic) score += 24;
    }

    return score;
  }

  function rankAndDedupeTracks(tracks, query, strictQueryMatch = false) {
    const qLower = String(query || '').toLowerCase();
    const filtered = tracks.filter((t) => t && !isHardSpam(t, qLower));
    const pool = filtered.length >= 3 ? filtered : tracks.filter(Boolean);

    const scored = pool.map((t) => ({ track: t, score: scoreTrackRelevance(t, query) }));
    scored.sort((a, b) => b.score - a.score);

    const seenKeys = new Set();
    const seenIds = new Set();
    const out = [];

    for (const entry of scored) {
      const t = entry.track;
      if (seenIds.has(t.id)) continue;
      const key = normalizeCompareKey(t.title, t.artist);
      if (seenKeys.has(key)) continue;
      if (strictQueryMatch && entry.score < -15 && out.length >= 5) continue;
      seenIds.add(t.id);
      seenKeys.add(key);
      out.push(t);
    }
    return out;
  }

  /* ---- Source A: JioSaavn Multi-Mirror Engine ---- */
  function extractSaavnUrls(arr) {
    const urls = {};
    if (!Array.isArray(arr)) return urls;
    arr.forEach((entry) => {
      const raw = entry && (entry.url || entry.link);
      if (!raw) return;
      const safe = sanitizeUrl(String(raw).replace(/^http:\/\//i, 'https://'), false);
      if (!safe) return;
      const q = String(entry.quality || '').toLowerCase();
      if (q.includes('320')) urls['320'] = safe;
      else if (q.includes('160')) urls['160'] = safe;
      else if (q.includes('96')) urls['96'] = safe;
      else if (!urls['160']) urls['160'] = safe;
    });
    return urls;
  }

  function selectQualityUrl(track, desiredQ = state.preferredQuality) {
    if (!track) return '';
    if (track.isLocal || track.isRadio || track.source === 'yt' || track.source === 'audius') return track.streamUrl || '';
    const u = track.urls || {};
    const order = desiredQ === '96' ? ['96', '160', '320'] : desiredQ === '160' ? ['160', '320', '96'] : ['320', '160', '96'];
    for (const k of order) {
      if (u[k]) return u[k];
    }
    return track.streamUrl || '';
  }

  function extractSaavnArtists(item) {
    if (item.artists && Array.isArray(item.artists.primary) && item.artists.primary.length > 0) {
      const list = [...new Set(item.artists.primary.map((a) => decodeEntities(a.name)).filter(Boolean))];
      if (list.length) return list.join(', ');
    }
    if (typeof item.primaryArtists === 'string' && item.primaryArtists.trim()) {
      return decodeEntities(item.primaryArtists);
    }
    if (item.artists && Array.isArray(item.artists.all) && item.artists.all.length > 0) {
      const list = [...new Set(item.artists.all.slice(0, 3).map((a) => decodeEntities(a.name)).filter(Boolean))];
      if (list.length) return list.join(', ');
    }
    return 'Unknown Artist';
  }

  function normalizeSaavnItem(item) {
    if (!item || typeof item !== 'object') return null;
    const urls = extractSaavnUrls(item.downloadUrl);
    const primaryUrl = urls[state.preferredQuality] || urls['320'] || urls['160'] || urls['96'];
    if (!primaryUrl) return null;

    let art = FALLBACK_ART;
    if (Array.isArray(item.image) && item.image.length > 0) {
      const bestImg = item.image.find((i) => String(i.quality || '').includes('500')) || item.image[item.image.length - 1];
      const cleanArt = sanitizeUrl(String((bestImg && (bestImg.url || bestImg.link)) || '').replace(/^http:\/\//i, 'https://'), false);
      if (cleanArt) art = cleanArt;
    }

    const rawId = String(item.id || Math.random().toString(36).slice(2, 9));
    return {
      id: `sv_${rawId}`,
      rawId,
      videoId: '',
      source: 'saavn',
      title: decodeEntities(item.name || item.title || 'Untitled'),
      artist: extractSaavnArtists(item),
      album: decodeEntities((item.album && item.album.name) || item.album || 'NOIR PRO'),
      language: String(item.language || '').toLowerCase(),
      year: String(item.year || ''),
      playCount: Number(item.playCount) || 0,
      duration: Number(item.duration) || 0,
      artwork: art,
      streamUrl: primaryUrl,
      urls,
      quality: urls['320'] ? '320K' : urls['160'] ? '160K' : '96K',
      isRadio: false,
      isLocal: false,
    };
  }

  function getOrderedMirrors(fastest, defaults) {
    return fastest ? [fastest, ...defaults.filter((m) => m !== fastest)] : [...defaults];
  }

  async function searchJioSaavnMirrors(query, signal, limit = 20) {
    const mirrors = getOrderedMirrors(state.fastestSaavnMirror, SAAVN_MIRRORS);

    const queryMirror = async (base) => {
      const json = await fetchJsonWithTimeout(`${base}/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`, 4200, signal);
      const raw = (json && json.data && Array.isArray(json.data.results) && json.data.results) || (json && Array.isArray(json.results) && json.results) || [];
      const tracks = raw.map(normalizeSaavnItem).filter(Boolean);
      if (tracks.length === 0) throw new Error('Empty');
      return { base, tracks };
    };

    if (!state.fastestSaavnMirror) {
      try {
        const winner = await Promise.any(mirrors.slice(0, 3).map(queryMirror));
        state.fastestSaavnMirror = winner.base;
        return winner.tracks;
      } catch (_) {}
    }

    for (const base of mirrors) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await queryMirror(base);
        state.fastestSaavnMirror = base;
        return res.tracks;
      } catch (err) {
        if (err && err.name === 'AbortError' && signal && signal.aborted) throw err;
        if (base === state.fastestSaavnMirror) state.fastestSaavnMirror = null;
      }
    }
    return [];
  }

  /* Native JioSaavn Song Suggestions API (for Vibe-Matched Autoplay) */
  async function fetchSaavnNativeSuggestions(rawSongId) {
    if (!rawSongId) return [];
    const mirrors = getOrderedMirrors(state.fastestSaavnMirror, SAAVN_MIRRORS);
    for (const base of mirrors.slice(0, 3)) {
      try {
        const json = await fetchJsonWithTimeout(`${base}/songs/${encodeURIComponent(rawSongId)}/suggestions?limit=15`, 4200);
        const raw = (json && Array.isArray(json.data) && json.data) || (json && json.data && Array.isArray(json.data.results) && json.data.results) || [];
        const tracks = raw.map(normalizeSaavnItem).filter(Boolean);
        if (tracks.length > 0) {
          state.fastestSaavnMirror = base;
          return tracks;
        }
      } catch (_) {}
    }
    return [];
  }

  /* ---- Source B: YouTube Music via Piped & Invidious (Global Catalog + Native Lyrics Search) ---- */
  function extractYtVideoId(urlOrId) {
    if (!urlOrId) return '';
    const str = String(urlOrId);
    const match = str.match(/[?&]v=([a-zA-Z0-9_-]{11})/) || str.match(/^([a-zA-Z0-9_-]{11})$/);
    return match ? match[1] : '';
  }

  function cleanYtTitleAndArtist(rawTitle, rawUploader) {
    let title = decodeEntities(String(rawTitle || 'Untitled'))
      .replace(/\s*\((official\s*(music\s*)?(video|audio|lyric\s*video)|hd|4k|audio)\)/gi, '')
      .replace(/\s*\[(official\s*(music\s*)?(video|audio|lyric\s*video)|hd|4k|audio)\]/gi, '')
      .replace(/\s*\|\s*(full\s*(video\s*)?song|official\s*(video|audio)).*$/i, '')
      .trim();
    let artist = decodeEntities(String(rawUploader || 'Artist'))
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/VEVO$/i, '')
      .trim();

    if (title.includes(' - ')) {
      const parts = title.split(' - ');
      if (parts.length >= 2 && parts[0].length <= 42) {
        const left = parts[0].trim();
        const right = parts.slice(1).join(' - ').trim();
        if (right.length >= 2) {
          if (!artist || artist.toLowerCase().includes('music') || artist.toLowerCase().includes('series') || artist.toLowerCase().includes('records') || left.toLowerCase().includes(artist.toLowerCase())) {
            artist = left;
          }
          title = right;
        }
      }
    }
    return { title: title || 'Untitled', artist: artist || 'Unknown Artist' };
  }
function normalizePipedSearchItem(item, isMusicFilter = true) {
    if (!item || typeof item !== 'object') return null;
    if (item.type && item.type !== 'stream') return null;
    const vid = extractYtVideoId(item.url || item.videoId);
    if (!vid) return null;

    const dur = Number(item.duration) || 0;
    if (dur < 0) return null; // skip live streams

    const { title, artist } = cleanYtTitleAndArtist(item.title, item.uploaderName);
    const art = sanitizeUrl(item.thumbnail, false) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    const isTopic = /-\s*topic$/i.test(String(item.uploaderName || '')) || isMusicFilter;

    return {
      id: `yt_${vid}`,
      rawId: vid,
      videoId: vid,
      source: 'yt',
      title,
      artist,
      album: 'Global Studio',
      language: '',
      year: '',
      playCount: Number(item.views) || 0,
      duration: dur,
      artwork: art,
      streamUrl: '',
      urls: {},
      quality: 'HD',
      isRadio: false,
      isLocal: false,
      verifiedChannel: Boolean(item.uploaderVerified),
      isTopicOrMusic: isTopic,
    };
  }

  function normalizeInvidiousSearchItem(item) {
    if (!item || item.type !== 'video' || !item.videoId) return null;
    const vid = extractYtVideoId(item.videoId);
    if (!vid) return null;
    const dur = Number(item.lengthSeconds) || 0;
    if (dur <= 0) return null;

    const { title, artist } = cleanYtTitleAndArtist(item.title, item.author);
    const thumbObj = Array.isArray(item.videoThumbnails) ? item.videoThumbnails.find((t) => t.quality === 'high' || t.quality === 'medium') || item.videoThumbnails[0] : null;
    const art = sanitizeUrl(thumbObj && thumbObj.url, false) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;

    return {
      id: `yt_${vid}`,
      rawId: vid,
      videoId: vid,
      source: 'yt',
      title,
      artist,
      album: 'Global Studio',
      language: '',
      year: '',
      playCount: Number(item.viewCount) || 0,
      duration: dur,
      artwork: art,
      streamUrl: '',
      urls: {},
      quality: 'HD',
      isRadio: false,
      isLocal: false,
      verifiedChannel: Boolean(item.authorVerified),
      isTopicOrMusic: /-\s*topic$/i.test(String(item.author || '')),
    };
  }

  async function searchYouTubeMusic(query, signal, filterMode = 'music_songs') {
    const pipedHosts = getOrderedMirrors(state.fastestPipedMirror, PIPED_MIRRORS);

    const queryPiped = async (base) => {
      const json = await fetchJsonWithTimeout(`${base}/search?q=${encodeURIComponent(query)}&filter=${filterMode}`, 4600, signal);
      const raw = (json && Array.isArray(json.items) && json.items) || [];
      const tracks = raw.map((x) => normalizePipedSearchItem(x, filterMode === 'music_songs')).filter(Boolean);
      if (tracks.length === 0) throw new Error('Empty');
      return { base, tracks };
    };

    try {
      const winner = await Promise.any(pipedHosts.slice(0, 3).map(queryPiped));
      state.fastestPipedMirror = winner.base;
      return winner.tracks;
    } catch (_) {}

    // Fallback to remaining Piped hosts
    for (const base of pipedHosts.slice(3)) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await queryPiped(base);
        state.fastestPipedMirror = base;
        return res.tracks;
      } catch (_) {}
    }

    // Secondary YouTube fallback: Invidious mirrors
    const invHosts = getOrderedMirrors(state.fastestInvMirror, INVIDIOUS_MIRRORS);
    for (const base of invHosts) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const qStr = filterMode === 'music_songs' ? `${query} official audio` : query;
        const json = await fetchJsonWithTimeout(`${base}/api/v1/search?q=${encodeURIComponent(qStr)}&type=video`, 4800, signal);
        if (Array.isArray(json) && json.length > 0) {
          const tracks = json.slice(0, 18).map(normalizeInvidiousSearchItem).filter(Boolean);
          if (tracks.length > 0) {
            state.fastestInvMirror = base;
            return tracks;
          }
        }
      } catch (_) {}
    }

    return [];
  }

  function pickBestAudioStream(streams, isInvidious = false) {
    if (!Array.isArray(streams) || streams.length === 0) return '';
    const valid = streams
      .map((s) => ({
        url: sanitizeUrl(s.url, false),
        mime: String(isInvidious ? (s.type || '') : (s.mimeType || '')).toLowerCase(),
        bitrate: Number(s.bitrate) || 0,
      }))
      .filter((s) => s.url && s.mime.startsWith('audio/'));

    if (valid.length === 0) return '';

    // Prefer M4A/MP4 audio first (100% compatible on Android Chrome, Safari, iOS), sorted by highest bitrate
    const m4a = valid.filter((s) => s.mime.includes('mp4') || s.mime.includes('m4a')).sort((a, b) => b.bitrate - a.bitrate);
    if (m4a.length > 0) return m4a[0].url;

    // Fallback to Opus/WebM sorted by bitrate
    valid.sort((a, b) => b.bitrate - a.bitrate);
    return valid[0].url;
  }

  async function resolveYouTubeAudioStream(videoId) {
    if (!videoId) return null;
    const cached = ytStreamCache.get(videoId);
    if (cached && (Date.now() - cached.ts) < YT_STREAM_TTL) return cached;

    const pipedHosts = getOrderedMirrors(state.fastestPipedMirror, PIPED_MIRRORS);
    const tryPiped = async (base) => {
      const json = await fetchJsonWithTimeout(`${base}/streams/${encodeURIComponent(videoId)}`, 5200);
      const url = pickBestAudioStream(json && json.audioStreams, false);
      if (!url) throw new Error('No audio stream');
      const related = Array.isArray(json.relatedStreams)
        ? json.relatedStreams.map((r) => normalizePipedSearchItem(r, true)).filter(Boolean).slice(0, 12)
        : [];
      return { base, url, related };
    };

    try {
      const winner = await Promise.any(pipedHosts.slice(0, 3).map(tryPiped));
      state.fastestPipedMirror = winner.base;
      const entry = { url: winner.url, related: winner.related, ts: Date.now() };
      ytStreamCache.set(videoId, entry);
      return entry;
    } catch (_) {}

    for (const base of pipedHosts.slice(3)) {
      try {
        const res = await tryPiped(base);
        state.fastestPipedMirror = base;
        const entry = { url: res.url, related: res.related, ts: Date.now() };
        ytStreamCache.set(videoId, entry);
        return entry;
      } catch (_) {}
    }

    // Fallback to Invidious video stream endpoint
    const invHosts = getOrderedMirrors(state.fastestInvMirror, INVIDIOUS_MIRRORS);
    for (const base of invHosts) {
      try {
        const json = await fetchJsonWithTimeout(`${base}/api/v1/videos/${encodeURIComponent(videoId)}`, 5200);
        const url = pickBestAudioStream(json && json.adaptiveFormats, true);
        if (url) {
          state.fastestInvMirror = base;
          const related = Array.isArray(json.recommendedVideos)
            ? json.recommendedVideos.map((v) => normalizeInvidiousSearchItem({ ...v, type: 'video' })).filter(Boolean).slice(0, 12)
            : [];
          const entry = { url, related, ts: Date.now() };
          ytStreamCache.set(videoId, entry);
          return entry;
        }
      } catch (_) {}
    }

    return null;
  }

  /* ---- Source C: LRCLIB Lyric-Line Resolver (Identifies Song Title/Artist from Lyric Phrases) ---- */
  async function resolveLyricSnippetToTitle(query, signal) {
    try {
      const results = await fetchJsonWithTimeout(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, 3600, signal);
      if (Array.isArray(results) && results.length > 0) {
        const top = results.find((r) => r.trackName && r.artistName) || results[0];
        if (top && top.trackName) {
          return `${top.trackName} ${top.artistName || ''}`.trim();
        }
      }
    } catch (_) {}
    return '';
  }

  /* ---- Source D: Audius Open Network Last-Resort Fallback ---- */
  async function searchAudiusFullFallback(query, signal) {
    const hosts = [state.audiusHost, 'https://discoveryprovider.audius.co', 'https://discoveryprovider2.audius.co'];
    for (const host of [...new Set(hosts)].slice(0, 3)) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const path = query
          ? `/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=NOIR_PRO&limit=16`
          : `/v1/tracks/trending?app_name=NOIR_PRO&limit=16`;
        const json = await fetchJsonWithTimeout(`${host}${path}`, 4200, signal);
        if (json && Array.isArray(json.data) && json.data.length > 0) {
          state.audiusHost = host;
          return json.data.map((t) => {
            const streamUrl = sanitizeUrl(`${host}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=NOIR_PRO`, false);
            if (!streamUrl) return null;
            const rawArt = t.artwork && (t.artwork['480x480'] || t.artwork['150x150']);
            return {
              id: `au_${t.id}`,
              rawId: String(t.id),
              videoId: '',
              source: 'audius',
              title: String(t.title || 'Untitled'),
              artist: String((t.user && t.user.name) || 'Independent Artist'),
              album: String(t.genre || 'NOIR PRO'),
              language: '',
              year: '',
              playCount: Number(t.play_count) || 0,
              duration: Number(t.duration) || 0,
              artwork: sanitizeUrl(rawArt, false) || FALLBACK_ART,
              streamUrl,
              urls: {},
              quality: 'HD',
              isRadio: false,
              isLocal: false,
            };
          }).filter(Boolean);
        }
      } catch (_) {}
    }
    return [];
  }
/* ---- Unified Multi-Source Search (Handles Global Artists + Mid-Song Lyrics + Anti-Fake Ranking) ---- */
  async function searchUnifiedTracks(query, signal) {
    const cleanQ = String(query || '').trim();
    const wordCount = cleanQ.split(/\s+/).filter(Boolean).length;
    const isPossibleLyric = wordCount >= 4;

    // Race JioSaavn + YouTube Music (Piped/Invidious) concurrently for full Indian + Global coverage
    const tasks = [
      searchJioSaavnMirrors(cleanQ, signal, 20).catch(() => []),
      searchYouTubeMusic(cleanQ, signal, 'music_songs').catch(() => []),
    ];
    if (isPossibleLyric) {
      tasks.push(searchYouTubeMusic(cleanQ, signal, 'videos').catch(() => []));
      tasks.push(resolveLyricSnippetToTitle(cleanQ, signal).catch(() => ''));
    }

    const settled = await Promise.all(tasks);
    if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');

    const saavnTracks = settled[0] || [];
    const ytMusicTracks = settled[1] || [];
    const ytVideoTracks = isPossibleLyric ? (settled[2] || []) : [];
    const resolvedLyricTitle = isPossibleLyric ? (settled[3] || '') : '';

    let merged = [...saavnTracks, ...ytMusicTracks, ...ytVideoTracks];

    // If user typed mid-song lyrics, resolve the detected canonical song on JioSaavn for instant 320K studio audio
    if (isPossibleLyric) {
      const lyricCandidate = resolvedLyricTitle || (ytMusicTracks[0] ? `${ytMusicTracks[0].title} ${ytMusicTracks[0].artist}` : (ytVideoTracks[0] ? `${ytVideoTracks[0].title} ${ytVideoTracks[0].artist}` : ''));
      if (lyricCandidate && lyricCandidate.toLowerCase() !== cleanQ.toLowerCase()) {
        const canonicalSaavn = await searchJioSaavnMirrors(lyricCandidate, signal, 10).catch(() => []);
        if (canonicalSaavn.length > 0) {
          merged = [...canonicalSaavn, ...merged];
        }
      }
    }

    let ranked = rankAndDedupeTracks(merged, isPossibleLyric && resolvedLyricTitle ? resolvedLyricTitle : cleanQ, true);

    if (ranked.length === 0) {
      const audius = await searchAudiusFullFallback(cleanQ, signal).catch(() => []);
      ranked = rankAndDedupeTracks(audius, cleanQ, false);
    }

    return ranked.slice(0, 30);
  }

  async function fetchFullSongs(query, headingText, recordSearch = false) {
    const cleanQ = String(query || '').trim();
    if (!cleanQ) return;

    if (activeSearchAbort) activeSearchAbort.abort();
    activeSearchAbort = new AbortController();
    const signal = activeSearchAbort.signal;

    if (headingText) document.getElementById('home-songs-heading').textContent = headingText;

    if (recordSearch && !state.incognito) {
      state.recentSearches = [cleanQ, ...state.recentSearches.filter((s) => s.toLowerCase() !== cleanQ.toLowerCase())].slice(0, 8);
      persistState(true);
      renderSearchChips();
    }

    const cacheKey = `q:${cleanQ.toLowerCase()}`;
    const cached = queryCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < QUERY_CACHE_TTL) {
      state.homeTracks = cached.tracks;
      renderTrackListDOM('home-tracks-list', cached.tracks, 'home');
      return;
    }

    renderSkeletonsDOM('home-tracks-list', 8);

    try {
      const tracks = await searchUnifiedTracks(cleanQ, signal);
      if (signal.aborted) return;

      if (tracks.length > 0) {
        queryCache.set(cacheKey, { ts: Date.now(), tracks });
      }
      state.homeTracks = tracks;
      renderTrackListDOM('home-tracks-list', tracks, 'home');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      renderTrackListDOM('home-tracks-list', [], 'home');
    }
  }

  /* ---- Multi-Query Mood Loader (Guarantees 16/16 Moods Return Curated Full Songs) ---- */
  async function fetchMoodSongs(mood) {
    if (!mood || !Array.isArray(mood.queries)) return;

    if (activeSearchAbort) activeSearchAbort.abort();
    activeSearchAbort = new AbortController();
    const signal = activeSearchAbort.signal;

    document.getElementById('home-songs-heading').textContent = mood.name;

    const cacheKey = `mood:${mood.id}`;
    const cached = queryCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < QUERY_CACHE_TTL) {
      state.homeTracks = cached.tracks;
      renderTrackListDOM('home-tracks-list', cached.tracks, 'home');
      return;
    }

    renderSkeletonsDOM('home-tracks-list', 8);

    try {
      // Query all 3 seed artists/hits in parallel across JioSaavn + YT Music fallback per seed
      const buckets = await Promise.all(
        mood.queries.map(async (q) => {
          let res = await searchJioSaavnMirrors(q, signal, 12).catch(() => []);
          if (res.length < 4) {
            const yt = await searchYouTubeMusic(q, signal, 'music_songs').catch(() => []);
            res = [...res, ...yt];
          }
          return rankAndDedupeTracks(res, q, false).slice(0, 10);
        })
      );

      if (signal.aborted) return;

      // Interleave tracks across the 3 buckets so the playlist has genuine variety
      const interleaved = [];
      const seen = new Set();
      const maxLen = Math.max(...buckets.map((b) => b.length), 0);
      for (let i = 0; i < maxLen; i++) {
        for (const bucket of buckets) {
          const t = bucket[i];
          if (!t) continue;
          const k = normalizeCompareKey(t.title, t.artist);
          if (!seen.has(k)) {
            seen.add(k);
            interleaved.push(t);
          }
        }
      }

      let finalTracks = interleaved.slice(0, 28);
      if (finalTracks.length === 0) {
        finalTracks = await searchAudiusFullFallback(mood.name, signal).catch(() => []);
      }

      if (finalTracks.length > 0) {
        queryCache.set(cacheKey, { ts: Date.now(), tracks: finalTracks });
      }
      state.homeTracks = finalTracks;
      renderTrackListDOM('home-tracks-list', finalTracks, 'home');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      renderTrackListDOM('home-tracks-list', [], 'home');
    }
  }
/* =======================================================================
     7. 24/7 LIVE RADIO ENGINE (HTTPS ONLY + RADIO BROWSER FAILOVER)
     ======================================================================= */
  function normalizeRadioItem(st) {
    const url = sanitizeUrl(st.url_resolved || st.url || '', false);
    if (!url) return null;
    return {
      id: `rad_${String(st.stationuuid || Math.random().toString(36).slice(2, 9))}`,
      rawId: String(st.stationuuid || ''),
      videoId: '',
      source: 'radio',
      title: String(st.name || 'Live FM').trim().replace(/\s+/g, ' ').slice(0, 80),
      artist: [st.countrycode || st.country || 'GLOBAL', st.bitrate ? `${st.bitrate}k` : 'LIVE'].filter(Boolean).join(' · '),
      album: 'NOIR Live Radio',
      duration: 0,
      artwork: sanitizeUrl(st.favicon, false) || '',
      streamUrl: url,
      urls: {},
      quality: 'LIVE',
      isRadio: true,
      isLocal: false,
      country: String(st.countrycode || '').slice(0, 8),
      bitrate: Number(st.bitrate) || 128,
    };
  }

  async function fetchRadioStations(params) {
    const cacheKey = `rad:${params}`;
    const cached = queryCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < QUERY_CACHE_TTL) return cached.stations;

    for (const base of RADIO_MIRRORS) {
      try {
        const url = `${base}/json/stations/search?hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=28&${params}`;
        const data = await fetchJsonWithTimeout(url, 4800);
        if (Array.isArray(data)) {
          const seen = new Set();
          const clean = data
            .map(normalizeRadioItem)
            .filter((s) => s && !seen.has(s.streamUrl) && seen.add(s.streamUrl));
          if (clean.length > 0) {
            queryCache.set(cacheKey, { ts: Date.now(), stations: clean });
            return clean;
          }
        }
      } catch (_) {}
    }
    return [];
  }

  async function loadHomeRadioStrip() {
    renderHomeRadioStripDOM(state.homeRadios);
    const live = await fetchRadioStations('tag=bollywood');
    if (live.length > 0) {
      state.homeRadios = [...live.slice(0, 8), ...BUILTIN_RADIOS.slice(0, 4)];
      renderHomeRadioStripDOM(state.homeRadios);
    }
  }

  async function loadRadioTab(genreObj, customQuery = '') {
    if (genreObj && genreObj.isFavFilter) {
      document.getElementById('radio-heading').textContent = 'Favourite Stations';
      state.radioStations = [...state.favRadios];
      renderRadioGridDOM(state.radioStations);
      return;
    }

    renderSkeletonsDOM('radio-stations-grid', 6);

    let stations = [];
    if (customQuery) {
      document.getElementById('radio-heading').textContent = `Stations for "${customQuery}"`;
      stations = await fetchRadioStations(`name=${encodeURIComponent(customQuery)}`);
      if (stations.length === 0) stations = await fetchRadioStations(`tag=${encodeURIComponent(customQuery.toLowerCase())}`);
    } else if (genreObj) {
      document.getElementById('radio-heading').textContent = `${genreObj.label} Radio`;
      stations = await fetchRadioStations(genreObj.params);
    }

    if (stations.length < 4 && !customQuery) {
      stations = [...stations, ...BUILTIN_RADIOS];
    } else if (stations.length === 0 && customQuery) {
      stations = BUILTIN_RADIOS.filter((s) => `${s.title} ${s.artist}`.toLowerCase().includes(customQuery.toLowerCase()));
    }

    state.radioStations = stations;
    renderRadioGridDOM(stations);
  }

  /* =======================================================================
     8. SYNCED LYRICS ENGINE (LRCLIB + LRC PARSER + TAP-TO-SEEK)
     ======================================================================= */
  function cleanTitleForLyrics(str) {
    return String(str || '')
      .replace(/\(from\s+[^)]+\)/gi, '')
      .replace(/\[[^\]]+\]/g, '')
      .replace(/\(feat\.[^)]+\)/gi, '')
      .replace(/\s*-\s*(from|remix|unplugged|lofi|slowed).*$/i, '')
      .trim();
  }

  function parseLrc(lrcText) {
    const lines = [];
    const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    String(lrcText || '').split(/\r?\n/).forEach((rawLine) => {
      const matches = [...rawLine.matchAll(regex)];
      const text = rawLine.replace(regex, '').trim();
      if (!text || matches.length === 0) return;
      matches.forEach((m) => {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const msStr = (m[3] || '0').padEnd(3, '0').slice(0, 3);
        const time = min * 60 + sec + parseInt(msStr, 10) / 1000;
        lines.push({ time, text });
      });
    });
    return lines.sort((a, b) => a.time - b.time);
  }

  async function fetchLyricsForTrack(track) {
    if (!track || track.isRadio) {
      state.lyrics = { trackId: track ? track.id : null, synced: [], plain: '', loading: false, activeIdx: -1 };
      renderLyricsDOM();
      return;
    }
    if (state.lyrics.trackId === track.id && (state.lyrics.synced.length > 0 || state.lyrics.plain)) {
      renderLyricsDOM();
      return;
    }

    state.lyrics = { trackId: track.id, synced: [], plain: '', loading: true, activeIdx: -1 };
    renderLyricsDOM();

    const title = cleanTitleForLyrics(track.title);
    const primaryArtist = String(track.artist || '').split(',')[0].trim();

    try {
      const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(primaryArtist)}`;
      let results = await fetchJsonWithTimeout(url, 6000);
      if (!Array.isArray(results) || results.length === 0) {
        results = await fetchJsonWithTimeout(`https://lrclib.net/api/search?q=${encodeURIComponent(`${title} ${primaryArtist}`)}`, 5000).catch(() => []);
      }
      if (state.currentTrack && state.currentTrack.id !== track.id) return;

      if (Array.isArray(results) && results.length > 0) {
        const best = results.find((r) => r.syncedLyrics) || results.find((r) => r.plainLyrics) || results[0];
        state.lyrics = {
          trackId: track.id,
          synced: best.syncedLyrics ? parseLrc(best.syncedLyrics) : [],
          plain: best.plainLyrics || '',
          loading: false,
          activeIdx: -1,
        };
      } else {
        state.lyrics = { trackId: track.id, synced: [], plain: '', loading: false, activeIdx: -1 };
      }
    } catch (_) {
      state.lyrics = { trackId: track.id, synced: [], plain: '', loading: false, activeIdx: -1 };
    }
    renderLyricsDOM();
  }

  function renderLyricsDOM() {
    const box = document.getElementById('lyrics-scroll-box');
    const titleEl = document.getElementById('lyrics-track-title');
    const subEl = document.getElementById('lyrics-status-sub');
    box.textContent = '';

    if (!state.currentTrack) {
      titleEl.textContent = 'Lyrics';
      subEl.textContent = 'Play a song to view synced lyrics';
      const p = document.createElement('div');
      p.className = 'text-center text-sm text-silver py-16';
      p.textContent = 'No song playing.';
      box.appendChild(p);
      return;
    }

    titleEl.textContent = state.currentTrack.title;

    if (state.currentTrack.isRadio) {
      subEl.textContent = 'Live radio stream';
      const p = document.createElement('div');
      p.className = 'text-center text-sm text-silver py-16';
      p.textContent = 'Synced lyrics are available for songs.';
      box.appendChild(p);
      return;
    }

    if (state.lyrics.loading) {
      subEl.textContent = 'Searching LRCLIB...';
      const p = document.createElement('div');
      p.className = 'text-center text-sm text-silver py-16 animate-pulse';
      p.textContent = 'Loading lyrics...';
      box.appendChild(p);
      return;
    }

    if (state.lyrics.synced.length > 0) {
      subEl.textContent = 'Synced · Tap any line to seek';
      state.lyrics.synced.forEach((line, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.lidx = String(idx);
        btn.className = 'lyric-line block w-full text-left font-display text-lg sm:text-xl font-semibold text-silver/55 hover:text-ink/90 leading-snug py-1 origin-left';
        btn.textContent = line.text;
        btn.addEventListener('click', () => {
          seekToSeconds(line.time);
        });
        box.appendChild(btn);
      });
      syncActiveLyricLine(true);
    } else if (state.lyrics.plain) {
      subEl.textContent = 'Plain lyrics';
      const pre = document.createElement('div');
      pre.className = 'whitespace-pre-line font-sans text-sm sm:text-base text-ink/85 leading-relaxed';
      pre.textContent = state.lyrics.plain;
      box.appendChild(pre);
    } else {
      subEl.textContent = 'Unavailable for this track';
      const p = document.createElement('div');
      p.className = 'text-center text-sm text-silver py-16';
      p.textContent = 'Lyrics not found for this track.';
      box.appendChild(p);
    }
  }

  function syncActiveLyricLine(forceScroll = false) {
    if (state.lyrics.synced.length === 0) return;
    const t = getActiveAudio().currentTime || 0;
    let idx = -1;
    for (let i = 0; i < state.lyrics.synced.length; i++) {
      if (t >= state.lyrics.synced[i].time - 0.15) idx = i;
      else break;
    }
    if (idx !== state.lyrics.activeIdx || forceScroll) {
      state.lyrics.activeIdx = idx;
      const box = document.getElementById('lyrics-scroll-box');
      const nodes = box.querySelectorAll('.lyric-line');
      nodes.forEach((n, i) => {
        n.classList.toggle('active-line', i === idx);
        if (i === idx && state.activeFsPanel === 'lyrics') {
          n.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }
  }
/* =======================================================================
     9. CORS-SAFE SMART PLAYBACK ENGINE + LAZY YT RESOLVER + 3-TIER AUTOPLAY
     ======================================================================= */
  function getActiveAudio() {
    return state.activeMode === 'cors' ? audioCors : audioDirect;
  }

  function stopBothAudio() {
    try { audioCors.pause(); } catch (_) {}
    try { audioDirect.pause(); } catch (_) {}
  }

  function applyAudioSettings() {
    const vol = state.muted ? 0 : state.volume;
    const rate = state.currentTrack && state.currentTrack.isRadio ? 1 : state.speed;

    audioDirect.volume = vol;
    audioDirect.playbackRate = rate;
    audioCors.volume = corsMediaNode ? 1.0 : vol;
    audioCors.playbackRate = rate;

    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.03);
    }

    const pct = Math.round(vol * 100);
    document.getElementById('fs-volume').value = pct;
    document.getElementById('fs-vol-ico').innerHTML = (state.muted || pct === 0) ? ICONS.mute : ICONS.vol;
    document.getElementById('eq-speed-readout').textContent = `${state.speed}x`;
    document.querySelectorAll('.spd-btn').forEach((b) => {
      const act = Number(b.getAttribute('data-spd')) === state.speed;
      b.className = act ? 'spd-btn py-1.5 rounded-lg bg-elevated accent-ring hairline text-ink' : 'spd-btn py-1.5 rounded-lg bg-obsidian hairline text-silver';
    });
  }

  function getHostFromUrl(url) {
    try { return new URL(url).hostname; } catch (_) { return ''; }
  }

  async function playTrack(track, contextList = null) {
    if (!track) return;
    const reqId = ++state.playReqId;

    // Update Queue immediately
    if (Array.isArray(contextList) && contextList.length > 0) {
      state.queue = [...contextList];
      state.queueIndex = state.queue.findIndex((t) => t.id === track.id);
      if (state.queueIndex === -1) {
        state.queue.unshift(track);
        state.queueIndex = 0;
      }
    } else {
      const found = state.queue.findIndex((t) => t.id === track.id);
      if (found >= 0) state.queueIndex = found;
      else {
        state.queue.push(track);
        state.queueIndex = state.queue.length - 1;
      }
    }

    state.currentTrack = track;
    state.streamRetryStep = 0;
    sessionPlayedIds.add(track.id);
    sessionPlayedIds.add(normalizeCompareKey(track.title, track.artist));

    document.getElementById('mini-player').classList.remove('hidden');
    updatePlayerUI();
    refreshVisibleLists();

    let cleanStream = '';

    // Lazy-resolve YouTube Music / Piped full audio stream on demand (prevents URL expiry)
    if (track.source === 'yt' && track.videoId) {
      const needsResolve = !track.streamUrl || (Date.now() - (track.resolvedAt || 0)) > YT_STREAM_TTL;
      if (needsResolve) {
        document.getElementById('fs-dsp-pill').textContent = 'LOADING...';
        const resolved = await resolveYouTubeAudioStream(track.videoId);
        if (reqId !== state.playReqId) return; // User switched track while resolving

        if (resolved && resolved.url) {
          track.streamUrl = resolved.url;
          track.resolvedAt = Date.now();
          track.relatedPiped = resolved.related || [];
          cleanStream = resolved.url;
        } else {
          // Cross-source rescue: search JioSaavn for exact title + artist if Piped nodes are busy
          const rescue = await searchJioSaavnMirrors(`${track.title} ${track.artist}`, null, 5).catch(() => []);
          if (reqId !== state.playReqId) return;
          if (rescue.length > 0) {
            cleanStream = selectQualityUrl(rescue[0]);
            track.streamUrl = cleanStream;
            track.urls = rescue[0].urls;
          } else {
            showToast('Global audio node busy — skipping');
            state.isPlaying = false;
            updatePlayerUI();
            if (state.queue.length > 1) setTimeout(() => playNext(false), 600);
            return;
          }
        }
      } else {
        cleanStream = sanitizeUrl(track.streamUrl, false);
      }
    } else {
      cleanStream = sanitizeUrl(selectQualityUrl(track), Boolean(track.isLocal));
    }

    if (reqId !== state.playReqId) return;
    if (!cleanStream) {
      showToast('Invalid or unsafe stream URL');
      return;
    }

    // YT/Piped streams use Direct mode for 100% CORS immunity; Local & CORS-clean streams use Web Audio EQ
    const host = getHostFromUrl(cleanStream);
    const useCors = track.isLocal || (track.source !== 'yt' && !track.isRadio && !corsBlockedHosts.has(host));

    if (!track.isRadio && !state.incognito) {
      state.recentTracks = [track, ...state.recentTracks.filter((t) => t.id !== track.id)].slice(0, 40);
      persistState(true);
    }

    if (track.artwork && track.artwork.startsWith('https://')) {
      extractDominantColorFromArt(track.artwork);
    }

    await startAudioElement(cleanStream, useCors);

    state.lyrics = { trackId: null, synced: [], plain: '', loading: false, activeIdx: -1 };
    if (state.activeFsPanel === 'lyrics') fetchLyricsForTrack(track);

    // Pre-fetch vibe-matched recommendations silently when approaching end of queue
    if (state.smartAutoplay && !track.isRadio && state.queueIndex >= state.queue.length - 2) {
      prefetchSimilarAutoplay(track, false);
    }
  }

  async function startAudioElement(url, useCors) {
    stopBothAudio();
    state.activeMode = useCors ? 'cors' : 'direct';

    if (useCors) {
      connectCorsAudioToGraph();
    }

    const el = getActiveAudio();
    el.src = url;
    applyAudioSettings();
    state.isPlaying = true;
    updatePlayerUI();
    refreshVisibleLists();

    try {
      await el.play();
      state.isPlaying = true;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (useCors && state.currentTrack && !state.currentTrack.isLocal) {
        const host = getHostFromUrl(url);
        if (host) corsBlockedHosts.add(host);
        await startAudioElement(url, false);
        return;
      }
      state.isPlaying = false;
      showToast('Tap play to start audio');
    }

    updatePlayerUI();
    updateMediaSession();
  }

  async function recoverFailedStream(failedMode) {
    const track = state.currentTrack;
    if (!track) return;

    if (failedMode === 'cors' && !track.isLocal) {
      const url = selectQualityUrl(track);
      const host = getHostFromUrl(url);
      if (host) corsBlockedHosts.add(host);
      await startAudioElement(url, false);
      return;
    }

    if (track.source === 'yt' && track.videoId && state.streamRetryStep < 1) {
      state.streamRetryStep += 1;
      ytStreamCache.delete(track.videoId);
      track.streamUrl = '';
      state.fastestPipedMirror = null;
      const fresh = await resolveYouTubeAudioStream(track.videoId);
      if (fresh && fresh.url) {
        track.streamUrl = fresh.url;
        track.resolvedAt = Date.now();
        await startAudioElement(fresh.url, false);
        return;
      }
    }

    if (!track.isRadio && !track.isLocal && track.urls) {
      const fallbacks = ['160', '96', '320'].map((k) => track.urls[k]).filter(Boolean);
      const curSrc = getActiveAudio().src;
      const alt = fallbacks.find((u) => u !== curSrc);
      if (alt && state.streamRetryStep < 2) {
        state.streamRetryStep += 1;
        showToast('Switching to backup audio bitrate...');
        await startAudioElement(alt, false);
        return;
      }
    }

    state.isPlaying = false;
    updatePlayerUI();
    if (track.isRadio) {
      showToast('Station unreachable — try another station');
    } else {
      showToast('Stream interrupted — skipping track');
      if (state.queue.length > 1) setTimeout(() => playNext(false), 700);
    }
  }

  function togglePlayPause() {
    if (!state.currentTrack) {
      if (state.homeTracks.length > 0) playTrack(state.homeTracks[0], state.homeTracks);
      else if (state.homeRadios.length > 0) playTrack(state.homeRadios[0], state.homeRadios);
      return;
    }
    const el = getActiveAudio();
    if (el.paused) {
      if (state.activeMode === 'cors') ensureAudioContext();
      el.play().then(() => {
        state.isPlaying = true;
        updatePlayerUI();
        updateMediaSession();
      }).catch(() => showToast('Could not resume audio'));
    } else {
      el.pause();
      state.isPlaying = false;
      updatePlayerUI();
      updateMediaSession();
    }
  }

  /* ---- 3-Tier Spotify-Style Vibe Recommendation Engine ---- */
  function selectDiverseRecommendations(candidates, seedTrack, limit = 8) {
    const queueKeys = new Set(state.queue.map((t) => normalizeCompareKey(t.title, t.artist)));
    const queueIds = new Set(state.queue.map((t) => t.id));
    const seedArtist = String(seedTrack.artist || '').split(',')[0].trim().toLowerCase();
    const seedLang = String(seedTrack.language || '').toLowerCase();

    const cleanPool = candidates.filter((t) => {
      if (!t || t.isRadio) return false;
      if (isHardSpam(t, '')) return false;
      const key = normalizeCompareKey(t.title, t.artist);
      if (queueIds.has(t.id) || queueKeys.has(key) || sessionPlayedIds.has(t.id) || sessionPlayedIds.has(key)) return false;
      return true;
    });

    const scored = cleanPool.map((t) => {
      let score = 0;
      const aLow = String(t.artist || '').split(',')[0].trim().toLowerCase();
      // Same language keeps vibe cohesive
      if (seedLang && t.language && t.language === seedLang) score += 25;
      // Slight preference for related/collaborator artists over pure single-artist repetition
      if (aLow && aLow !== seedArtist) score += 12;
      else if (aLow === seedArtist) score += 6;
      // Penalize soft spam
      const hay = `${t.title} ${t.artist}`.toLowerCase();
      for (const term of SOFT_SPAM_TERMS) {
        if (hay.includes(term)) score -= 50;
      }
      if (t.playCount > 0) score += Math.min(20, Math.log10(t.playCount + 1) * 3);
      return { track: t, artistKey: aLow, score };
    });

    scored.sort((a, b) => b.score - a.score);

    // Diversity cap: max 2 tracks per artist in one batch
    const artistCount = new Map();
    const picked = [];
    const seen = new Set();
    for (const item of scored) {
      const k = normalizeCompareKey(item.track.title, item.track.artist);
      if (seen.has(k)) continue;
      const cnt = artistCount.get(item.artistKey) || 0;
      if (cnt >= 2 && scored.length > limit) continue;
      seen.add(k);
      artistCount.set(item.artistKey, cnt + 1);
      picked.push(item.track);
      if (picked.length >= limit) break;
    }
    return picked;
  }

  async function prefetchSimilarAutoplay(seedTrack, playImmediately = false) {
    if (state.autoplayBusy || !seedTrack || seedTrack.isRadio) return false;
    state.autoplayBusy = true;

    try {
      let candidates = [];

      // Tier 1: Native JioSaavn Song Suggestions API (Exact vibe, mood & language graph)
      if (seedTrack.source === 'saavn' && seedTrack.rawId) {
        const nativeSug = await fetchSaavnNativeSuggestions(seedTrack.rawId);
        candidates.push(...nativeSug);
      }

      // Tier 2: Native YouTube Music Related Streams (Global / Ed Sheeran / Indie graph)
      if (seedTrack.source === 'yt') {
        if (Array.isArray(seedTrack.relatedPiped) && seedTrack.relatedPiped.length > 0) {
          candidates.push(...seedTrack.relatedPiped);
        } else if (seedTrack.videoId) {
          const info = await resolveYouTubeAudioStream(seedTrack.videoId);
          if (info && Array.isArray(info.related)) candidates.push(...info.related);
        }
      }

      // Tier 3: Taste-Vector Multi-Artist / Mood Fallback if < 6 candidates
      if (candidates.length < 6) {
        const artists = String(seedTrack.artist || '').split(',').map((a) => a.trim()).filter((a) => a && a !== 'Unknown Artist' && a !== 'Local Audio');
        const primaryArtist = artists[0] || '';
        const secondaryArtist = artists[1] || '';
        const activeMood = MOODS.find((m) => m.id === state.activeMoodId);

        const extraQueries = [];
        if (primaryArtist) extraQueries.push(primaryArtist);
        if (secondaryArtist) extraQueries.push(secondaryArtist);
        else if (activeMood && activeMood.queries[0]) extraQueries.push(activeMood.queries[0]);

        for (const q of extraQueries.slice(0, 2)) {
          const moreSaavn = await searchJioSaavnMirrors(q, null, 12).catch(() => []);
          candidates.push(...moreSaavn);
          if (moreSaavn.length < 4) {
            const moreYt = await searchYouTubeMusic(q, null, 'music_songs').catch(() => []);
            candidates.push(...moreYt);
          }
        }
      }

      const fresh = selectDiverseRecommendations(candidates, seedTrack, 8);
      if (fresh.length > 0) {
        state.queue.push(...fresh);
        if (state.activeTab === 'library' && state.libSubTab === 'queue') {
          renderTrackListDOM('queue-tracks-list', state.queue, 'queue');
        }
        if (playImmediately) {
          state.queueIndex += 1;
          showToast(`Up Next: ${fresh.length} similar vibes queued`);
          playTrack(state.queue[state.queueIndex]);
        }
        return true;
      }
    } catch (_) {}
    finally {
      state.autoplayBusy = false;
    }
    return false;
  }

  async function playNext(autoEnd = false) {
    if (autoEnd && state.sleepMode === 'eot') {
      setSleepTimer('0');
      state.isPlaying = false;
      updatePlayerUI();
      showToast('Sleep timer: stopped at end of track');
      return;
    }
    if (state.queue.length === 0) return;

    if (autoEnd && state.repeat === 'one' && state.currentTrack && !state.currentTrack.isRadio) {
      const el = getActiveAudio();
      el.currentTime = 0;
      el.play().catch(() => {});
      return;
    }

    let nextIdx = state.queueIndex + 1;
    if (state.shuffle && state.queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * state.queue.length);
      } while (nextIdx === state.queueIndex);
    } else if (nextIdx >= state.queue.length) {
      if (state.repeat === 'all') {
        nextIdx = 0;
      } else if (state.smartAutoplay && state.currentTrack && !state.currentTrack.isRadio) {
        const continued = await prefetchSimilarAutoplay(state.currentTrack, true);
        if (continued) return;
        state.isPlaying = false;
        updatePlayerUI();
        return;
      } else if (!autoEnd) {
        nextIdx = 0;
      } else {
        state.isPlaying = false;
        updatePlayerUI();
        return;
      }
    }

    state.queueIndex = nextIdx;
    playTrack(state.queue[nextIdx]);
  }

  function playPrev() {
    if (state.queue.length === 0) return;
    const el = getActiveAudio();
    if (state.currentTrack && !state.currentTrack.isRadio && el.currentTime > 3.5) {
      el.currentTime = 0;
      return;
    }
    let prevIdx = state.queueIndex - 1;
    if (prevIdx < 0) prevIdx = state.queue.length - 1;
    state.queueIndex = prevIdx;
    playTrack(state.queue[prevIdx]);
  }

  function seekToSeconds(sec) {
    if (!state.currentTrack || state.currentTrack.isRadio) return;
    const el = getActiveAudio();
    if (!Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = Math.max(0, Math.min(el.duration, sec));
    syncProgressUI();
    syncMediaPosition();
    syncActiveLyricLine(true);
  }

  function seekBy(delta) {
    const el = getActiveAudio();
    seekToSeconds((el.currentTime || 0) + delta);
  }
/* =======================================================================
     10. MEDIA SESSION API (LOCKSCREEN & BACKGROUND PLAY CONTROLS)
     ======================================================================= */
  function updateMediaSession() {
    if (!('mediaSession' in navigator) || !state.currentTrack) return;
    try {
      const t = state.currentTrack;
      const art = t.artwork && t.artwork.startsWith('https://') ? t.artwork : FALLBACK_ART;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: t.isRadio ? 'NOIR PRO Live Radio' : (t.album || 'NOIR PRO'),
        artwork: [{ src: art, sizes: '512x512', type: art.startsWith('data:image/svg') ? 'image/svg+xml' : 'image/jpeg' }],
      });
      navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
      syncMediaPosition();
    } catch (_) {}
  }

  function syncMediaPosition() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!state.currentTrack || state.currentTrack.isRadio) return;
    try {
      const el = getActiveAudio();
      if (Number.isFinite(el.duration) && el.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: el.duration,
          playbackRate: el.playbackRate || 1,
          position: Math.min(el.currentTime || 0, el.duration),
        });
      }
    } catch (_) {}
  }

  function bindMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const map = [
      ['play', () => { if (!state.isPlaying) togglePlayPause(); }],
      ['pause', () => { if (state.isPlaying) togglePlayPause(); }],
      ['previoustrack', () => playPrev()],
      ['nexttrack', () => playNext(false)],
      ['seekbackward', (d) => seekBy(-(d && d.seekOffset ? d.seekOffset : 10))],
      ['seekforward', (d) => seekBy(d && d.seekOffset ? d.seekOffset : 10)],
      ['seekto', (d) => { if (d && Number.isFinite(d.seekTime)) seekToSeconds(d.seekTime); }],
    ];
    map.forEach(([action, fn]) => {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch (_) {}
    });
  }
/* =======================================================================
     11. SAFE DOM RENDERERS
     ======================================================================= */
  function renderSearchChips() {
    const row = document.getElementById('search-chips-row');
    row.textContent = '';
    const list = state.recentSearches.length > 0 ? [...state.recentSearches, ...DEFAULT_CHIPS.filter((c) => !state.recentSearches.includes(c))].slice(0, 9) : DEFAULT_CHIPS;

    list.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shrink-0 px-3 py-1.5 rounded-full bg-graphite hover:bg-elevated hairline text-xs font-medium text-silver hover:text-ink transition-colors';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        const inp = document.getElementById('song-search-input');
        inp.value = label;
        document.getElementById('song-search-clear').classList.remove('hidden');
        document.getElementById('song-search-clear').classList.add('flex');
        state.activeMoodId = null;
        renderMoodsDOM();
        fetchFullSongs(label, label, false);
      });
      row.appendChild(btn);
    });
  }

  function renderMoodsDOM() {
    const grid = document.getElementById('moods-grid');
    grid.textContent = '';

    MOODS.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.setProperty('--m-rgb', m.rgb);
      btn.className = `mood-card snap-start shrink-0 ${state.moodsExpanded ? 'w-full' : 'w-36 sm:w-auto'} h-[74px] p-3 rounded-2xl flex flex-col justify-between text-left ${state.activeMoodId === m.id ? 'mood-active' : ''}`;

      const icoWrap = document.createElement('div');
      icoWrap.className = 'relative z-10 w-7 h-7 rounded-lg flex items-center justify-center';
      icoWrap.style.background = `rgba(${m.rgb}, 0.14)`;
      icoWrap.style.color = `rgb(${m.rgb})`;
      icoWrap.innerHTML = ICONS[m.icon] || ICONS.m_star;

      const name = document.createElement('div');
      name.className = 'relative z-10 font-display font-semibold text-xs text-ink truncate';
      name.textContent = m.name;

      btn.append(icoWrap, name);
      btn.addEventListener('click', () => {
        state.activeMoodId = m.id;
        setAccentRgb(m.rgb);
        renderMoodsDOM();
        fetchMoodSongs(m);
      });
      grid.appendChild(btn);
    });
  }

  function getStationMonogram(name) {
    const parts = String(name || 'FM').replace(/[^a-zA-Z0-9\s]/g, '').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || 'FM').slice(0, 2).toUpperCase();
  }

  function createStationAvatar(station) {
    const box = document.createElement('div');
    box.className = 'w-11 h-11 rounded-xl bg-elevated hairline overflow-hidden shrink-0 flex items-center justify-center font-display font-bold text-xs text-silver';
    const mono = getStationMonogram(station.title);
    if (station.artwork) {
      const img = document.createElement('img');
      img.src = station.artwork;
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.className = 'w-full h-full object-cover';
      img.onerror = () => {
        img.remove();
        box.textContent = mono;
      };
      box.appendChild(img);
    } else {
      box.textContent = mono;
    }
    return box;
  }

  function renderHomeRadioStripDOM(stations) {
    const strip = document.getElementById('home-radio-strip');
    strip.textContent = '';

    stations.slice(0, 10).forEach((s) => {
      const active = state.currentTrack && state.currentTrack.id === s.id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `snap-start shrink-0 w-44 p-2.5 rounded-2xl bg-graphite hover:bg-elevated hairline flex items-center gap-2.5 text-left transition-colors ${active ? 'border-red-500/45 bg-elevated' : ''}`;

      card.appendChild(createStationAvatar(s));

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const title = document.createElement('div');
      title.className = 'font-medium text-xs text-ink truncate';
      title.textContent = s.title;

      const sub = document.createElement('div');
      sub.className = 'flex items-center gap-1.5 mt-1 font-mono text-[10px] text-silver';
      const dot = document.createElement('span');
      dot.className = 'w-1.5 h-1.5 rounded-full bg-red-500 live-dot';
      const lbl = document.createElement('span');
      lbl.textContent = active && state.isPlaying ? 'ON AIR' : 'LIVE';
      sub.append(dot, lbl);

      info.append(title, sub);
      card.appendChild(info);

      card.addEventListener('click', () => playTrack(s, stations));
      strip.appendChild(card);
    });
  }

  function renderRadioGenresDOM() {
    const row = document.getElementById('radio-genres-row');
    row.textContent = '';

    RADIO_GENRES.forEach((g) => {
      const active = state.activeRadioGenre === g.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = active
        ? 'shrink-0 px-3.5 py-1.5 rounded-full bg-elevated accent-ring hairline text-xs font-medium text-ink transition-colors'
        : 'shrink-0 px-3.5 py-1.5 rounded-full bg-graphite hover:bg-elevated hairline text-xs font-medium text-silver hover:text-ink transition-colors';
      btn.textContent = g.label;
      btn.addEventListener('click', () => {
        state.activeRadioGenre = g.id;
        document.getElementById('radio-search-input').value = '';
        document.getElementById('radio-search-clear').classList.add('hidden');
        renderRadioGenresDOM();
        loadRadioTab(g);
      });
      row.appendChild(btn);
    });
  }

  function isFavRadio(id) {
    return state.favRadios.some((r) => r.id === id);
  }

  function toggleFavRadio(station) {
    const idx = state.favRadios.findIndex((r) => r.id === station.id);
    if (idx >= 0) {
      state.favRadios.splice(idx, 1);
      showToast('Removed station from Favourites');
    } else {
      state.favRadios.unshift({ ...station });
      showToast('Saved station to Favourites');
    }
    persistState(false);
    if (state.activeRadioGenre === 'favs') {
      state.radioStations = [...state.favRadios];
    }
    renderRadioGridDOM(state.radioStations);
  }

  function renderRadioGridDOM(stations) {
    const grid = document.getElementById('radio-stations-grid');
    grid.textContent = '';

    if (!stations || stations.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'col-span-full py-14 text-center text-xs text-silver';
      empty.textContent = state.activeRadioGenre === 'favs' ? 'Tap the heart on any radio station to save it here.' : 'No stations found. Try another search.';
      grid.appendChild(empty);
      return;
    }

    stations.forEach((s) => {
      const active = state.currentTrack && state.currentTrack.id === s.id;
      const fav = isFavRadio(s.id);

      const card = document.createElement('div');
      card.className = `flex items-center gap-3 p-3 rounded-2xl bg-graphite hover:bg-elevated hairline cursor-pointer transition-colors ${active ? 'border-red-500/45 bg-elevated' : ''}`;

      card.appendChild(createStationAvatar(s));

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const title = document.createElement('div');
      title.className = 'font-medium text-sm text-ink truncate';
      title.textContent = s.title;

      const meta = document.createElement('div');
      meta.className = 'flex items-center gap-1.5 mt-0.5 font-mono text-[10px] text-silver truncate';
      meta.textContent = s.artist || 'LIVE HTTPS';
      info.append(title, meta);

      const right = document.createElement('div');
      right.className = 'flex items-center gap-1.5 shrink-0';

      const badge = document.createElement('span');
      badge.className = 'px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 font-mono text-[9px] font-semibold text-red-300';
      badge.textContent = active && state.isPlaying ? 'ON AIR' : 'LIVE';

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `w-8 h-8 rounded-full flex items-center justify-center transition-colors ${fav ? 'accent-text' : 'text-silver hover:text-ink'}`;
      favBtn.setAttribute('aria-label', 'Favourite station');
      favBtn.innerHTML = fav ? ICONS['heart-fill'] : ICONS.heart;
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavRadio(s);
      });

      right.append(badge, favBtn);
      card.append(info, right);
      card.addEventListener('click', () => playTrack(s, stations));
      grid.appendChild(card);
    });
  }

  function renderSkeletonsDOM(containerId, count = 6) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.textContent = '';
    for (let i = 0; i < count; i++) {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-3 p-2';
      const sq = document.createElement('div');
      sq.className = 'w-12 h-12 rounded-xl skel shrink-0';
      const col = document.createElement('div');
      col.className = 'flex-1 space-y-2';
      const l1 = document.createElement('div');
      l1.className = 'h-3.5 rounded-md skel';
      l1.style.width = `${48 + (i % 3) * 14}%`;
      const l2 = document.createElement('div');
      l2.className = 'h-2.5 rounded-md skel';
      l2.style.width = `${28 + (i % 2) * 14}%`;
      col.append(l1, l2);
      row.append(sq, col);
      el.appendChild(row);
    }
  }

  function isLiked(id) {
    return state.likedSongs.some((t) => t.id === id);
  }

  function toggleLike(track) {
    if (!track) return;
    if (track.isRadio) {
      toggleFavRadio(track);
      updatePlayerUI();
      return;
    }
    const idx = state.likedSongs.findIndex((t) => t.id === track.id);
    if (idx >= 0) {
      state.likedSongs.splice(idx, 1);
      showToast('Removed from Liked Songs');
    } else {
      state.likedSongs.unshift({ ...track });
      showToast('Saved to Liked Songs');
    }
    persistState(false);
    updatePlayerUI();
    refreshVisibleLists();
  }

  function renderTrackListDOM(containerId, tracks, context, extraOpts = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.textContent = '';

    if (!tracks || tracks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'py-12 text-center text-xs text-silver';
      empty.textContent =
        context === 'liked' ? 'Songs you like will appear here.'
        : context === 'recent' ? 'Your listening history will appear here.'
        : context === 'queue' ? 'Queue is empty. Play any song or tap + to add.'
        : context === 'local' ? 'No device audio files added yet.'
        : context === 'playlist' ? 'This playlist is empty. Tap + on any song to add it.'
        : 'No songs found. Try another song, artist or lyric line.';
      container.appendChild(empty);
      return;
    }

    tracks.forEach((t, idx) => {
      const active = state.currentTrack && state.currentTrack.id === t.id && (context !== 'queue' || idx === state.queueIndex);
      const liked = isLiked(t.id);

      const row = document.createElement('div');
      row.className = `flex items-center gap-3 p-2 rounded-2xl cursor-pointer transition-colors ${active ? 'bg-elevated hairline accent-ring' : 'hover:bg-graphite border border-transparent'}`;

      const artWrap = document.createElement('div');
      artWrap.className = 'relative w-12 h-12 rounded-xl bg-elevated hairline overflow-hidden shrink-0';
      const img = document.createElement('img');
      img.src = t.artwork || FALLBACK_ART;
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.className = 'w-full h-full object-cover';
      img.onerror = () => { img.src = FALLBACK_ART; };
      artWrap.appendChild(img);

      if (active) {
        const ov = document.createElement('div');
        ov.className = `absolute inset-0 bg-black/60 flex items-center justify-center gap-[2.5px] ${state.isPlaying ? 'eq-live' : ''}`;
        for (let b = 0; b < 3; b++) {
          const bar = document.createElement('span');
          bar.className = 'eq-b';
          ov.appendChild(bar);
        }
        artWrap.appendChild(ov);
      }

      const meta = document.createElement('div');
      meta.className = 'min-w-0 flex-1';
      const title = document.createElement('div');
      title.className = `text-sm truncate ${active ? 'font-semibold text-white' : 'font-medium text-ink'}`;
      title.textContent = t.title;
      const artist = document.createElement('div');
      artist.className = 'text-xs text-silver truncate mt-0.5';
      artist.textContent = t.artist;
      meta.append(title, artist);

      const dur = document.createElement('span');
      dur.className = 'hidden sm:inline font-mono text-[11px] text-silver/80 tabular-nums shrink-0';
      dur.textContent = t.duration ? formatTime(t.duration) : '';

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-0.5 shrink-0';

      if (context === 'queue') {
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'w-8 h-8 rounded-full text-silver hover:text-ink hover:bg-white/[0.06] flex items-center justify-center';
        upBtn.setAttribute('aria-label', 'Move up');
        upBtn.innerHTML = ICONS['arrow-up'];
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idx <= 0) return;
          [state.queue[idx - 1], state.queue[idx]] = [state.queue[idx], state.queue[idx - 1]];
          if (state.queueIndex === idx) state.queueIndex = idx - 1;
          else if (state.queueIndex === idx - 1) state.queueIndex = idx;
          renderTrackListDOM('queue-tracks-list', state.queue, 'queue');
        });

        const dnBtn = document.createElement('button');
        dnBtn.type = 'button';
        dnBtn.className = 'w-8 h-8 rounded-full text-silver hover:text-ink hover:bg-white/[0.06] flex items-center justify-center';
        dnBtn.setAttribute('aria-label', 'Move down');
        dnBtn.innerHTML = ICONS['arrow-down'];
        dnBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idx >= state.queue.length - 1) return;
          [state.queue[idx + 1], state.queue[idx]] = [state.queue[idx], state.queue[idx + 1]];
          if (state.queueIndex === idx) state.queueIndex = idx + 1;
          else if (state.queueIndex === idx + 1) state.queueIndex = idx;
          renderTrackListDOM('queue-tracks-list', state.queue, 'queue');
        });

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'w-8 h-8 rounded-full text-silver hover:text-red-400 hover:bg-white/[0.06] flex items-center justify-center';
        rmBtn.setAttribute('aria-label', 'Remove');
        rmBtn.innerHTML = ICONS.trash;
        rmBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.queue.splice(idx, 1);
          if (idx < state.queueIndex) state.queueIndex -= 1;
          else if (idx === state.queueIndex) state.queueIndex = -1;
          renderTrackListDOM('queue-tracks-list', state.queue, 'queue');
        });

        actions.append(upBtn, dnBtn, rmBtn);
      } else {
        const likeBtn = document.createElement('button');
        likeBtn.type = 'button';
        likeBtn.className = `w-8 h-8 rounded-full flex items-center justify-center transition-colors ${liked ? 'accent-text' : 'text-silver hover:text-ink'}`;
        likeBtn.setAttribute('aria-label', 'Like');
        likeBtn.innerHTML = liked ? ICONS['heart-fill'] : ICONS.heart;
        likeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleLike(t);
        });

        const plBtn = document.createElement('button');
        plBtn.type = 'button';
        plBtn.className = 'w-8 h-8 rounded-full text-silver hover:text-ink flex items-center justify-center';
        plBtn.setAttribute('aria-label', 'Add to Playlist');
        plBtn.title = 'Add to Playlist';
        plBtn.innerHTML = ICONS.plus;
        plBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openAddToPlaylistModal(t);
        });

        if (context === 'playlist' && extraOpts.playlistId) {
          const rmPlBtn = document.createElement('button');
          rmPlBtn.type = 'button';
          rmPlBtn.className = 'w-8 h-8 rounded-full text-silver hover:text-red-400 flex items-center justify-center';
          rmPlBtn.setAttribute('aria-label', 'Remove from playlist');
          rmPlBtn.innerHTML = ICONS.trash;
          rmPlBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            removeTrackFromPlaylist(extraOpts.playlistId, idx);
          });
          actions.append(likeBtn, rmPlBtn);
        } else {
          const qBtn = document.createElement('button');
          qBtn.type = 'button';
          qBtn.className = 'hidden sm:flex w-8 h-8 rounded-full text-silver hover:text-ink items-center justify-center';
          qBtn.setAttribute('aria-label', 'Add to Queue');
          qBtn.title = 'Add to Queue';
          qBtn.innerHTML = ICONS.queue;
          qBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            state.queue.push(t);
            showToast(`Queued "${t.title}"`);
          });
          actions.append(likeBtn, plBtn, qBtn);
        }
      }

      row.append(artWrap, meta, dur, actions);
      row.addEventListener('click', () => {
        if (context === 'queue') {
          state.queueIndex = idx;
          playTrack(state.queue[idx]);
        } else {
          playTrack(t, tracks);
        }
      });
      container.appendChild(row);
    });
  }
/* =======================================================================
     12. CUSTOM PLAYLISTS + PROTOTYPE-SAFE JSON EXPORT & IMPORT
     ======================================================================= */
  let pendingTrackForPlaylist = null;
  let renamePlaylistTargetId = null;

  function renderPlaylistsDOM() {
    const grid = document.getElementById('playlists-grid');
    grid.textContent = '';

    if (state.playlists.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'col-span-full py-10 text-center text-xs text-silver';
      empty.textContent = 'Create your first custom playlist to organize favourite full tracks.';
      grid.appendChild(empty);
      return;
    }

    state.playlists.forEach((pl) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'p-3.5 rounded-2xl bg-graphite hover:bg-elevated hairline flex items-center gap-3 text-left transition-colors';

      const thumb = document.createElement('div');
      thumb.className = 'w-12 h-12 rounded-xl bg-elevated hairline overflow-hidden shrink-0 flex items-center justify-center text-silver';
      if (pl.tracks[0] && pl.tracks[0].artwork) {
        const img = document.createElement('img');
        img.src = pl.tracks[0].artwork;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.className = 'w-full h-full object-cover';
        img.onerror = () => { img.src = FALLBACK_ART; };
        thumb.appendChild(img);
      } else {
        thumb.innerHTML = ICONS.library;
      }

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const name = document.createElement('div');
      name.className = 'font-display font-semibold text-sm text-ink truncate';
      name.textContent = pl.name;
      const cnt = document.createElement('div');
      cnt.className = 'font-mono text-[11px] text-silver mt-0.5';
      cnt.textContent = `${pl.tracks.length} track${pl.tracks.length === 1 ? '' : 's'}`;
      info.append(name, cnt);

      card.append(thumb, info);
      card.addEventListener('click', () => openPlaylistDetail(pl.id));
      grid.appendChild(card);
    });
  }

  function openPlaylistDetail(plId) {
    const pl = state.playlists.find((p) => p.id === plId);
    if (!pl) return;
    state.openPlaylistId = plId;
    document.getElementById('playlists-index-view').classList.add('hidden');
    document.getElementById('playlist-detail-view').classList.remove('hidden');
    document.getElementById('playlist-detail-title').textContent = pl.name;
    document.getElementById('playlist-detail-meta').textContent = `${pl.tracks.length} track${pl.tracks.length === 1 ? '' : 's'}`;
    renderTrackListDOM('playlist-tracks-list', pl.tracks, 'playlist', { playlistId: pl.id });
  }

  function closePlaylistDetail() {
    state.openPlaylistId = null;
    document.getElementById('playlist-detail-view').classList.add('hidden');
    document.getElementById('playlists-index-view').classList.remove('hidden');
    renderPlaylistsDOM();
  }

  function removeTrackFromPlaylist(plId, trackIdx) {
    const pl = state.playlists.find((p) => p.id === plId);
    if (!pl) return;
    pl.tracks.splice(trackIdx, 1);
    persistState(false);
    openPlaylistDetail(plId);
    showToast('Removed from playlist');
  }

  function openAddToPlaylistModal(track) {
    if (!track || track.isRadio) {
      showToast('Radio stations can be saved under Radio Favourites');
      return;
    }
    pendingTrackForPlaylist = track;
    document.getElementById('modal-add-pl-track').textContent = `${track.title} — ${track.artist}`;
    const list = document.getElementById('modal-add-pl-list');
    list.textContent = '';

    if (state.playlists.length === 0) {
      const p = document.createElement('div');
      p.className = 'text-xs text-silver py-4 text-center';
      p.textContent = 'No playlists yet. Create one below.';
      list.appendChild(p);
    } else {
      state.playlists.forEach((pl) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full px-3.5 py-2.5 rounded-xl bg-obsidian hover:bg-elevated hairline flex items-center justify-between text-left transition-colors';
        const n = document.createElement('span');
        n.className = 'text-sm text-ink truncate';
        n.textContent = pl.name;
        const c = document.createElement('span');
        c.className = 'font-mono text-[10px] text-silver';
        c.textContent = `${pl.tracks.length}`;
        btn.append(n, c);
        btn.addEventListener('click', () => {
          if (!pl.tracks.some((x) => x.id === track.id)) {
            pl.tracks.push({ ...track });
            persistState(false);
            showToast(`Added to "${pl.name}"`);
          } else {
            showToast(`Already in "${pl.name}"`);
          }
          closeModal('modal-add-playlist');
          if (state.openPlaylistId === pl.id) openPlaylistDetail(pl.id);
        });
        list.appendChild(btn);
      });
    }
    openModal('modal-add-playlist');
  }

  function openNamePlaylistModal(renameId = null) {
    renamePlaylistTargetId = renameId;
    const heading = document.getElementById('modal-name-pl-heading');
    const input = document.getElementById('modal-pl-input');
    if (renameId) {
      const pl = state.playlists.find((p) => p.id === renameId);
      heading.textContent = 'Rename Playlist';
      input.value = pl ? pl.name : '';
    } else {
      heading.textContent = 'New Playlist';
      input.value = '';
    }
    openModal('modal-name-playlist');
    setTimeout(() => input.focus(), 120);
  }

  function exportLibraryJson() {
    const stripVolatile = (t) => (t.source === 'yt' ? { ...t, streamUrl: '', relatedPiped: undefined } : t);
    const backup = {
      app: 'NOIR_PRO',
      version: 2,
      exportedAt: new Date().toISOString(),
      likedSongs: state.likedSongs.filter((t) => !t.isLocal).map(stripVolatile),
      favRadios: state.favRadios,
      playlists: state.playlists.map((p) => ({
        id: p.id,
        name: p.name,
        tracks: p.tracks.filter((t) => !t.isLocal).map(stripVolatile),
      })),
    };
    const jsonStr = JSON.stringify(backup, null, 2);
    try {
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `noir-pro-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Library backup exported as JSON');
    } catch (_) {
      try {
        const ta = document.createElement('textarea');
        ta.value = jsonStr;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast('Backup JSON copied to clipboard');
      } catch (__) {
        showToast('Export failed');
      }
    }
  }

  function importLibraryJsonFile(file) {
    if (!file || file.size > 5 * 1024 * 1024) {
      showToast('Invalid or oversized backup file (max 5MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = safeJsonParse(String(reader.result || ''));
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'NOIR_PRO') {
        showToast('Invalid NOIR PRO backup schema');
        return;
      }

      let importedCount = 0;
      if (Array.isArray(parsed.likedSongs)) {
        const validLiked = parsed.likedSongs.slice(0, 500).map(sanitizeTrackRecord).filter(Boolean);
        const existingIds = new Set(state.likedSongs.map((t) => t.id));
        validLiked.forEach((t) => { if (!existingIds.has(t.id)) { state.likedSongs.push(t); importedCount++; } });
      }
      if (Array.isArray(parsed.favRadios)) {
        const validRad = parsed.favRadios.slice(0, 200).map(sanitizeTrackRecord).filter((r) => r && r.isRadio);
        const existingIds = new Set(state.favRadios.map((r) => r.id));
        validRad.forEach((r) => { if (!existingIds.has(r.id)) { state.favRadios.push(r); importedCount++; } });
      }
      if (Array.isArray(parsed.playlists)) {
        parsed.playlists.slice(0, 50).forEach((pl) => {
          if (!pl || typeof pl !== 'object' || typeof pl.name !== 'string') return;
          const cleanName = pl.name.trim().slice(0, 48);
          if (!cleanName) return;
          const cleanTracks = Array.isArray(pl.tracks) ? pl.tracks.slice(0, 300).map(sanitizeTrackRecord).filter(Boolean) : [];
          state.playlists.push({
            id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            tracks: cleanTracks,
          });
          importedCount += cleanTracks.length;
        });
      }

      persistState(false);
      refreshVisibleLists();
      showToast(`Backup imported (${importedCount} items restored)`);
    };
    reader.onerror = () => showToast('Could not read backup file');
    reader.readAsText(file);
  }
/* =======================================================================
     13. PLAYER UI UPDATES, VISUALIZER & SLEEP TIMER
     ======================================================================= */
  function updatePlayerUI() {
    const t = state.currentTrack;
    const playing = state.isPlaying;

    document.getElementById('mini-play-ico').innerHTML = playing ? ICONS.pause : ICONS.play;
    document.getElementById('fs-play-ico').innerHTML = playing ? ICONS['pause-lg'] : ICONS['play-lg'];

    const shBtn = document.getElementById('fs-shuffle-btn');
    shBtn.classList.toggle('accent-text', state.shuffle);
    shBtn.classList.toggle('text-silver', !state.shuffle);

    const repBtn = document.getElementById('fs-repeat-btn');
    repBtn.classList.toggle('accent-text', state.repeat !== 'off');
    repBtn.classList.toggle('text-silver', state.repeat === 'off');
    document.getElementById('fs-repeat-ico').innerHTML = state.repeat === 'one' ? ICONS['repeat-one'] : ICONS.repeat;

    document.getElementById('fs-autoplay-label').textContent = state.smartAutoplay ? 'Autoplay: On' : 'Autoplay: Off';
    document.getElementById('fs-autoplay-btn').classList.toggle('accent-ring', state.smartAutoplay);

    const dspNote = document.getElementById('eq-mode-note');
    dspNote.textContent = state.activeMode === 'cors'
      ? 'Real-time 5-band Web Audio DSP active'
      : 'Direct stream mode (EQ active on local & CORS streams)';

    if (!t) return;

    const art = t.artwork || FALLBACK_ART;
    const miniArt = document.getElementById('mini-art');
    const fsArt = document.getElementById('fs-art');
    miniArt.src = art;
    miniArt.onerror = () => { miniArt.src = FALLBACK_ART; };
    fsArt.src = art;
    fsArt.onerror = () => { fsArt.src = FALLBACK_ART; };
    fsArt.classList.toggle('scale-[1.03]', playing);

    document.getElementById('mini-title').textContent = t.title;
    document.getElementById('mini-artist').textContent = t.isRadio ? 'Live Radio' : t.artist;
    document.getElementById('fs-title').textContent = t.title;
    document.getElementById('fs-artist').textContent = t.artist;

    const dspPill = document.getElementById('fs-dsp-pill');
    dspPill.textContent = t.isRadio
      ? 'LIVE'
      : t.isLocal
        ? 'LOCAL · DSP'
        : t.source === 'yt'
          ? 'GLOBAL · HD'
          : `${state.preferredQuality}K${state.activeMode === 'cors' ? ' · EQ' : ''}`;

    document.getElementById('fs-seek-wrap').classList.toggle('hidden', Boolean(t.isRadio));
    const liveBadge = document.getElementById('fs-live-badge');
    liveBadge.classList.toggle('hidden', !t.isRadio);
    liveBadge.classList.toggle('flex', Boolean(t.isRadio));

    const miniBar = document.getElementById('mini-progress-bar');
    if (t.isRadio) {
      miniBar.style.width = '100%';
      miniBar.className = 'h-full bg-red-500';
    } else {
      miniBar.className = 'h-full bg-ink transition-[width] duration-200';
    }

    const liked = t.isRadio ? isFavRadio(t.id) : isLiked(t.id);
    const likeBtn = document.getElementById('fs-like-btn');
    likeBtn.classList.toggle('accent-text', liked);
    likeBtn.classList.toggle('text-silver', !liked);
    document.getElementById('fs-like-ico').innerHTML = liked ? ICONS['heart-fill'] : ICONS.heart;
  }

  function syncProgressUI() {
    if (state.isSeeking || !state.currentTrack || state.currentTrack.isRadio) return;
    const el = getActiveAudio();
    const cur = el.currentTime || 0;
    const dur = Number.isFinite(el.duration) ? el.duration : (state.currentTrack.duration || 0);
    const pct = dur > 0 ? Math.min(1, cur / dur) : 0;

    document.getElementById('fs-time-cur').textContent = formatTime(cur);
    document.getElementById('fs-time-dur').textContent = formatTime(dur);
    document.getElementById('fs-seek').value = Math.round(pct * 1000);
    document.getElementById('mini-progress-bar').style.width = `${(pct * 100).toFixed(2)}%`;

    syncActiveLyricLine(false);
  }

  const vizCanvas = document.getElementById('viz-canvas');
  const vizCtx = vizCanvas.getContext('2d');
  const smoothLevels = new Float32Array(36);
  let vizPhase = 0;

  function resizeVizCanvas() {
    if (!vizCanvas || !vizCanvas.parentElement) return;
    const w = vizCanvas.parentElement.getBoundingClientRect().width;
    if (w <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    vizCanvas.width = Math.floor(w * dpr);
    vizCanvas.height = Math.floor(36 * dpr);
    vizCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function renderVisualizerLoop() {
    requestAnimationFrame(renderVisualizerLoop);
    if (!document.getElementById('fs-player').classList.contains('open') || state.activeFsPanel !== 'deck') return;

    const w = vizCanvas.parentElement.getBoundingClientRect().width;
    const h = 36;
    if (w <= 0) return;
    vizCtx.clearRect(0, 0, w, h);

    const bars = 36;
    const gap = 3.5;
    const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
    const realFFT = Boolean(analyser && fftData && ((state.isPlaying && state.activeMode === 'cors') || state.ambientMode !== 'off'));

    if (realFFT) analyser.getByteFrequencyData(fftData);
    vizPhase += state.isPlaying ? 0.08 * state.speed : 0.01;

    for (let i = 0; i < bars; i++) {
      let target = 0.06;
      if (realFFT) {
        const bin = Math.floor((i / bars) * (fftData.length * 0.62));
        target = Math.max(0.06, (fftData[bin] / 255) * 0.94);
      } else if (state.isPlaying) {
        const env = Math.sin((i / (bars - 1)) * Math.PI);
        const p1 = 0.5 + 0.5 * Math.sin(vizPhase * 2.3 + i * 0.52);
        const p2 = 0.5 + 0.5 * Math.cos(vizPhase * 4.2 - i * 1.1);
        target = 0.12 + (0.25 + 0.75 * env) * (p1 * 0.6 + p2 * 0.4) * 0.85;
      }
      smoothLevels[i] += (target - smoothLevels[i]) * 0.22;

      const bh = Math.max(3, smoothLevels[i] * (h - 4));
      const x = i * (barW + gap);
      const y = (h - bh) / 2;

      vizCtx.fillStyle = state.currentTrack && state.currentTrack.isRadio
        ? `rgba(239, 68, 68, ${(0.28 + smoothLevels[i] * 0.65).toFixed(2)})`
        : `rgba(${state.accentRgb}, ${(0.28 + smoothLevels[i] * 0.68).toFixed(2)})`;
      if (vizCtx.roundRect) {
        vizCtx.beginPath();
        vizCtx.roundRect(x, y, barW, bh, 2);
        vizCtx.fill();
      } else {
        vizCtx.fillRect(x, y, barW, bh);
      }
    }
  }

  function setSleepTimer(val) {
    if (state.sleepInterval) {
      clearInterval(state.sleepInterval);
      state.sleepInterval = null;
    }
    if (val === '0') {
      state.sleepMode = 'off';
      state.sleepSec = 0;
      showToast('Sleep timer off');
    } else if (val === 'eot') {
      state.sleepMode = 'eot';
      state.sleepSec = 0;
      showToast('Will pause after current song');
    } else {
      const mins = Number(val);
      state.sleepMode = 'timer';
      state.sleepSec = mins * 60;
      showToast(`Sleep timer set: ${mins} min`);
      state.sleepInterval = setInterval(() => {
        state.sleepSec -= 1;
        if (state.sleepSec <= 0) {
          clearInterval(state.sleepInterval);
          state.sleepInterval = null;
          state.sleepMode = 'off';
          stopBothAudio();
          setAmbientLayer('off');
          state.isPlaying = false;
          updatePlayerUI();
          updateMediaSession();
          updateSleepUI('0');
          showToast('Sleep timer finished — paused');
        } else {
          renderSleepReadouts();
        }
      }, 1000);
    }
    updateSleepUI(val);
  }

  function renderSleepReadouts() {
    const label = state.sleepMode === 'eot' ? 'End' : state.sleepMode === 'timer' ? formatTime(state.sleepSec) : 'Off';
    document.getElementById('eq-sleep-readout').textContent = label;
    document.getElementById('fs-sleep-btn-text').textContent = state.sleepMode === 'off' ? 'Timer' : label;
    const hPill = document.getElementById('header-sleep-pill');
    document.getElementById('header-sleep-val').textContent = label;
    hPill.classList.toggle('hidden', state.sleepMode === 'off');
    hPill.classList.toggle('flex', state.sleepMode !== 'off');
  }

  function updateSleepUI(selected) {
    renderSleepReadouts();
    document.querySelectorAll('.sleep-btn').forEach((btn) => {
      const act = btn.getAttribute('data-sleep') === String(selected);
      btn.className = `${btn.getAttribute('data-sleep') === 'eot' ? 'col-span-2 ' : ''}sleep-btn py-1.5 rounded-lg ${act ? 'bg-elevated accent-ring text-ink' : 'bg-obsidian text-silver'} hairline`;
    });
  }

  function buildEqSlidersDOM() {
    const wrap = document.getElementById('eq-bands-container');
    wrap.textContent = '';

    EQ_BANDS.forEach((b, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-3';

      const lbl = document.createElement('span');
      lbl.className = 'font-mono text-[10px] text-silver w-12 shrink-0';
      lbl.textContent = b.label;

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '-12';
      slider.max = '12';
      slider.step = '1';
      slider.value = String(state.eqGains[idx]);
      slider.id = `eq-band-${idx}`;
      slider.className = 'noir-slider flex-1';
      slider.setAttribute('aria-label', `${b.label} EQ gain`);

      const valEl = document.createElement('span');
      valEl.id = `eq-band-val-${idx}`;
      valEl.className = 'font-mono text-[10px] text-ink w-9 text-right shrink-0 tabular-nums';
      valEl.textContent = `${state.eqGains[idx] > 0 ? '+' : ''}${state.eqGains[idx]}dB`;

      slider.addEventListener('input', () => {
        state.eqGains[idx] = Number(slider.value);
        valEl.textContent = `${state.eqGains[idx] > 0 ? '+' : ''}${state.eqGains[idx]}dB`;
        syncWebAudioEQ();
      });

      row.append(lbl, slider, valEl);
      wrap.appendChild(row);
    });
  }

  function syncEqSliderValuesUI() {
    state.eqGains.forEach((g, idx) => {
      const s = document.getElementById(`eq-band-${idx}`);
      const v = document.getElementById(`eq-band-val-${idx}`);
      if (s) s.value = String(g);
      if (v) v.textContent = `${g > 0 ? '+' : ''}${g}dB`;
    });
    syncWebAudioEQ();
  }
/* =======================================================================
     14. NAVIGATION, MODALS, LOCAL FILES & EVENT WIRING
     ======================================================================= */
  function refreshVisibleLists() {
    renderTrackListDOM('home-tracks-list', state.homeTracks, 'home');
    renderHomeRadioStripDOM(state.homeRadios);
    if (state.activeTab === 'radio') renderRadioGridDOM(state.radioStations);
    if (state.activeTab === 'library') {
      if (state.libSubTab === 'liked') renderTrackListDOM('liked-tracks-list', state.likedSongs, 'liked');
      if (state.libSubTab === 'playlists') {
        if (state.openPlaylistId) openPlaylistDetail(state.openPlaylistId);
        else renderPlaylistsDOM();
      }
      if (state.libSubTab === 'recent') renderTrackListDOM('recent-tracks-list', state.recentTracks, 'recent');
      if (state.libSubTab === 'queue') renderTrackListDOM('queue-tracks-list', state.queue, 'queue');
    }
    if (state.activeTab === 'local') {
      document.getElementById('local-count-badge').textContent = `${state.localTracks.length} file${state.localTracks.length === 1 ? '' : 's'}`;
      renderTrackListDOM('local-tracks-list', state.localTracks, 'local');
    }
  }

  function switchMainTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.add('hidden'));
    document.getElementById(`view-${tab}`).classList.remove('hidden');

    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      const act = btn.getAttribute('data-tab') === tab;
      btn.classList.toggle('text-ink', act);
      btn.classList.toggle('text-silver', !act);
    });

    document.getElementById('main-scroll').scrollTop = 0;

    if (tab === 'radio' && state.radioStations.length <= BUILTIN_RADIOS.length) {
      const g = RADIO_GENRES.find((x) => x.id === state.activeRadioGenre) || RADIO_GENRES[0];
      loadRadioTab(g);
    }
    refreshVisibleLists();
  }

  function switchLibSubTab(sub) {
    state.libSubTab = sub;
    document.querySelectorAll('.lib-panel').forEach((p) => p.classList.add('hidden'));
    document.getElementById(`lib-panel-${sub}`).classList.remove('hidden');
    document.querySelectorAll('.lib-sub-btn').forEach((btn) => {
      const act = btn.getAttribute('data-libsub') === sub;
      btn.className = act
        ? 'lib-sub-btn py-2 rounded-xl bg-elevated text-ink transition-colors'
        : 'lib-sub-btn py-2 rounded-xl text-silver hover:text-ink transition-colors';
    });
    if (sub === 'playlists' && state.openPlaylistId) openPlaylistDetail(state.openPlaylistId);
    else refreshVisibleLists();
  }

  function openFullScreenPlayer(panel = 'deck') {
    document.getElementById('fs-player').classList.add('open');
    switchFsPanel(panel);
    setTimeout(resizeVizCanvas, 60);
  }

  function closeFullScreenPlayer() {
    document.getElementById('fs-player').classList.remove('open');
  }

  function switchFsPanel(panel) {
    state.activeFsPanel = panel;
    document.querySelectorAll('.fs-panel').forEach((p) => p.classList.add('hidden'));
    document.getElementById(`fs-panel-${panel}`).classList.remove('hidden');
    document.querySelectorAll('.fs-tab-btn').forEach((btn) => {
      const act = btn.getAttribute('data-fspanel') === panel;
      btn.className = act
        ? 'fs-tab-btn px-3.5 py-1.5 rounded-full bg-elevated text-ink transition-colors'
        : 'fs-tab-btn px-3.5 py-1.5 rounded-full text-silver hover:text-ink transition-colors';
    });
    if (panel === 'deck') setTimeout(resizeVizCanvas, 40);
    if (panel === 'lyrics' && state.currentTrack) fetchLyricsForTrack(state.currentTrack);
  }

  function openModal(id) {
    document.getElementById(id).classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
  }

  let confirmCallback = null;
  function showConfirmDialog(title, msg, onConfirm) {
    confirmCallback = onConfirm;
    document.getElementById('modal-confirm-title').textContent = title;
    document.getElementById('modal-confirm-msg').textContent = msg;
    openModal('modal-confirm');
  }

  function handleLocalFileUpload(files) {
    if (!files || files.length === 0) return;
    const added = [];
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('audio/') && !/\.(mp3|wav|flac|ogg|m4a)$/i.test(file.name)) return;
      const clean = file.name.replace(/\.[^/.]+$/, '');
      const parts = clean.split(' - ');
      const track = {
        id: `loc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        rawId: '',
        videoId: '',
        source: 'local',
        title: parts.length > 1 ? parts.slice(1).join(' - ') : clean,
        artist: parts.length > 1 ? parts[0] : 'Local Audio',
        album: 'Device Storage',
        duration: 0,
        artwork: FALLBACK_ART,
        streamUrl: URL.createObjectURL(file),
        urls: {},
        quality: 'LOCAL',
        isRadio: false,
        isLocal: true,
      };
      const probe = new Audio();
      probe.src = track.streamUrl;
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration)) {
          track.duration = Math.floor(probe.duration);
          if (state.activeTab === 'local') refreshVisibleLists();
        }
      };
      state.localTracks.unshift(track);
      added.push(track);
    });

    if (added.length > 0) {
      refreshVisibleLists();
      showToast(`Imported ${added.length} local file${added.length === 1 ? '' : 's'}`);
      if (!state.isPlaying) playTrack(added[0], state.localTracks);
    } else {
      showToast('No supported audio files selected');
    }
  }

  function bindAllEvents() {
    [
      { el: audioCors, mode: 'cors' },
      { el: audioDirect, mode: 'direct' },
    ].forEach(({ el, mode }) => {
      el.addEventListener('timeupdate', () => {
        if (state.activeMode === mode) syncProgressUI();
      });
      el.addEventListener('loadedmetadata', () => {
        if (state.activeMode === mode) { syncProgressUI(); syncMediaPosition(); }
      });
      el.addEventListener('ended', () => {
        if (state.activeMode === mode && state.currentTrack && !state.currentTrack.isRadio) playNext(true);
      });
      el.addEventListener('play', () => {
        if (state.activeMode === mode) { state.isPlaying = true; updatePlayerUI(); refreshVisibleLists(); }
      });
      el.addEventListener('pause', () => {
        if (state.activeMode === mode) { state.isPlaying = false; updatePlayerUI(); refreshVisibleLists(); }
      });
      el.addEventListener('error', () => {
        if (state.activeMode === mode && state.currentTrack) recoverFailedStream(mode);
      });
    });
document.getElementById('brand-home-btn').addEventListener('click', () => switchMainTab('home'));

    document.getElementById('incognito-btn').addEventListener('click', () => {
      state.incognito = !state.incognito;
      const btn = document.getElementById('incognito-btn');
      btn.classList.toggle('accent-ring', state.incognito);
      btn.classList.toggle('accent-bg-soft', state.incognito);
      btn.classList.toggle('text-ink', state.incognito);
      btn.querySelector('.ico').innerHTML = state.incognito ? ICONS['shield-on'] : ICONS.shield;
      showToast(state.incognito ? 'Privacy mode ON — history & searches paused' : 'Privacy mode OFF');
    });

    document.getElementById('quality-btn').addEventListener('click', () => {
      const cycle = ['320', '160', '96'];
      state.preferredQuality = cycle[(cycle.indexOf(state.preferredQuality) + 1) % cycle.length];
      document.getElementById('quality-btn').textContent = `${state.preferredQuality}K`;
      persistState(false);
      showToast(`Streaming quality set to ${state.preferredQuality} kbps`);
    });

    document.getElementById('header-sleep-pill').addEventListener('click', () => openFullScreenPlayer('eq'));

    document.getElementById('install-btn').addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        try {
          deferredInstallPrompt.prompt();
          const choice = await deferredInstallPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') showToast('Installing NOIR PRO...');
          deferredInstallPrompt = null;
          return;
        } catch (_) {}
      }
      openModal('modal-install');
    });

    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchMainTab(btn.getAttribute('data-tab')));
    });
    document.getElementById('home-all-radio-btn').addEventListener('click', () => switchMainTab('radio'));

    document.getElementById('moods-expand-btn').addEventListener('click', () => {
      state.moodsExpanded = !state.moodsExpanded;
      const grid = document.getElementById('moods-grid');
      grid.classList.toggle('grid', state.moodsExpanded);
      grid.classList.toggle('grid-cols-2', state.moodsExpanded);
      grid.classList.toggle('flex', !state.moodsExpanded);
      grid.classList.toggle('overflow-x-auto', !state.moodsExpanded);
      document.getElementById('moods-expand-btn').textContent = state.moodsExpanded ? 'Show less' : `See all ${MOODS.length}`;
      renderMoodsDOM();
    });

    const sInput = document.getElementById('song-search-input');
    const sClear = document.getElementById('song-search-clear');
    let sTimer = null;

    sInput.addEventListener('input', () => {
      const val = sInput.value;
      sClear.classList.toggle('hidden', !val);
      sClear.classList.toggle('flex', Boolean(val));
      clearTimeout(sTimer);
      if (!val.trim()) {
        state.activeMoodId = 'bollywood';
        renderMoodsDOM();
        fetchMoodSongs(MOODS[1]);
        return;
      }
      sTimer = setTimeout(() => {
        state.activeMoodId = null;
        renderMoodsDOM();
        fetchFullSongs(val.trim(), `Results for "${val.trim()}"`, true);
      }, 380);
    });

    sInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && sInput.value.trim()) {
        clearTimeout(sTimer);
        state.activeMoodId = null;
        renderMoodsDOM();
        fetchFullSongs(sInput.value.trim(), `Results for "${sInput.value.trim()}"`, true);
        sInput.blur();
      }
    });

    sClear.addEventListener('click', () => {
      sInput.value = '';
      sClear.classList.add('hidden');
      sClear.classList.remove('flex');
      state.activeMoodId = 'bollywood';
      renderMoodsDOM();
      fetchMoodSongs(MOODS[1]);
    });

    document.getElementById('home-play-all-btn').addEventListener('click', () => {
      if (state.homeTracks.length > 0) playTrack(state.homeTracks[0], state.homeTracks);
    });

    const rInput = document.getElementById('radio-search-input');
    const rClear = document.getElementById('radio-search-clear');
    let rTimer = null;

    rInput.addEventListener('input', () => {
      const val = rInput.value;
      rClear.classList.toggle('hidden', !val);
      rClear.classList.toggle('flex', Boolean(val));
      clearTimeout(rTimer);
      rTimer = setTimeout(() => {
        if (val.trim()) loadRadioTab(null, val.trim());
        else loadRadioTab(RADIO_GENRES.find((x) => x.id === state.activeRadioGenre) || RADIO_GENRES[0]);
      }, 380);
    });
    rClear.addEventListener('click', () => {
      rInput.value = '';
      rClear.classList.add('hidden');
      loadRadioTab(RADIO_GENRES.find((x) => x.id === state.activeRadioGenre) || RADIO_GENRES[0]);
    });
    document.getElementById('radio-refresh-btn').addEventListener('click', () => {
      queryCache.clear();
      const q = rInput.value.trim();
      if (q) loadRadioTab(null, q);
      else loadRadioTab(RADIO_GENRES.find((x) => x.id === state.activeRadioGenre) || RADIO_GENRES[0]);
    });

    document.querySelectorAll('.lib-sub-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchLibSubTab(btn.getAttribute('data-libsub')));
    });
    document.getElementById('play-liked-btn').addEventListener('click', () => {
      if (state.likedSongs.length > 0) playTrack(state.likedSongs[0], state.likedSongs);
      else showToast('Like a few songs first');
    });
    document.getElementById('clear-recent-btn').addEventListener('click', () => {
      state.recentTracks = [];
      persistState(true);
      refreshVisibleLists();
      showToast('Listening history cleared');
    });
    document.getElementById('queue-clear-btn').addEventListener('click', () => {
      state.queue = [];
      state.queueIndex = -1;
      refreshVisibleLists();
      showToast('Queue cleared');
    });
    document.getElementById('queue-shuffle-btn').addEventListener('click', () => {
      if (state.queue.length < 2) return;
      for (let i = state.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [state.queue[i], state.queue[j]] = [state.queue[j], state.queue[i]];
      }
      if (state.currentTrack) state.queueIndex = state.queue.findIndex((t) => t.id === state.currentTrack.id);
      refreshVisibleLists();
      showToast('Queue shuffled');
    });

    document.getElementById('create-playlist-btn').addEventListener('click', () => openNamePlaylistModal(null));
    document.getElementById('modal-quick-new-pl').addEventListener('click', () => {
      closeModal('modal-add-playlist');
      openNamePlaylistModal(null);
    });
    document.getElementById('playlist-back-btn').addEventListener('click', closePlaylistDetail);
    document.getElementById('playlist-rename-btn').addEventListener('click', () => {
      if (state.openPlaylistId) openNamePlaylistModal(state.openPlaylistId);
    });
    document.getElementById('playlist-delete-btn').addEventListener('click', () => {
      const pl = state.playlists.find((p) => p.id === state.openPlaylistId);
      if (!pl) return;
      showConfirmDialog('Delete Playlist', `Delete "${pl.name}" permanently?`, () => {
        state.playlists = state.playlists.filter((p) => p.id !== pl.id);
        persistState(false);
        closePlaylistDetail();
        showToast('Playlist deleted');
      });
    });
    document.getElementById('playlist-play-all-btn').addEventListener('click', () => {
      const pl = state.playlists.find((p) => p.id === state.openPlaylistId);
      if (pl && pl.tracks.length > 0) playTrack(pl.tracks[0], pl.tracks);
      else showToast('Playlist is empty');
    });

    document.getElementById('modal-pl-save-btn').addEventListener('click', () => {
      const name = document.getElementById('modal-pl-input').value.trim();
      if (!name) { showToast('Enter a playlist name'); return; }
      if (renamePlaylistTargetId) {
        const pl = state.playlists.find((p) => p.id === renamePlaylistTargetId);
        if (pl) {
          pl.name = name;
          persistState(false);
          openPlaylistDetail(pl.id);
          showToast('Playlist renamed');
        }
      } else {
        const newPl = {
          id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          tracks: pendingTrackForPlaylist ? [{ ...pendingTrackForPlaylist }] : [],
        };
        state.playlists.unshift(newPl);
        persistState(false);
        showToast(pendingTrackForPlaylist ? `Created "${name}" & added track` : `Created "${name}"`);
        pendingTrackForPlaylist = null;
        renderPlaylistsDOM();
      }
      closeModal('modal-name-playlist');
    });

    document.getElementById('export-json-btn').addEventListener('click', exportLibraryJson);
    const jsonInp = document.getElementById('json-import-input');
    document.getElementById('import-json-btn').addEventListener('click', () => jsonInp.click());
    jsonInp.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) importLibraryJsonFile(e.target.files[0]);
      jsonInp.value = '';
    });

    document.getElementById('wipe-data-btn').addEventListener('click', () => {
      showConfirmDialog('Wipe All Local Data', 'This will erase all liked songs, custom playlists, favourite radios, and listening history from this device.', () => {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        state.likedSongs = [];
        state.favRadios = [];
        state.recentTracks = [];
        state.recentSearches = [];
        state.playlists = [];
        state.openPlaylistId = null;
        renderSearchChips();
        refreshVisibleLists();
        updatePlayerUI();
        showToast('All local data wiped cleanly');
      });
    });

    const localInp = document.getElementById('local-file-input');
    const dropzone = document.getElementById('local-dropzone');
    dropzone.addEventListener('click', () => localInp.click());
    localInp.addEventListener('change', (e) => {
      handleLocalFileUpload(e.target.files);
      localInp.value = '';
    });
    ['dragenter', 'dragover'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('accent-ring', 'bg-elevated'); }));
    ['dragleave', 'drop'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('accent-ring', 'bg-elevated'); }));
    dropzone.addEventListener('drop', (e) => handleLocalFileUpload(e.dataTransfer.files));

    document.getElementById('mini-expand-btn').addEventListener('click', () => openFullScreenPlayer('deck'));
    document.getElementById('mini-play-btn').addEventListener('click', togglePlayPause);
    document.getElementById('mini-next-btn').addEventListener('click', () => playNext(false));

    document.getElementById('fs-close-btn').addEventListener('click', closeFullScreenPlayer);
    document.querySelectorAll('.fs-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchFsPanel(btn.getAttribute('data-fspanel')));
    });
    document.getElementById('fs-add-playlist-btn').addEventListener('click', () => {
      if (state.currentTrack) openAddToPlaylistModal(state.currentTrack);
    });

    document.getElementById('fs-play-btn').addEventListener('click', togglePlayPause);
    document.getElementById('fs-next-btn').addEventListener('click', () => playNext(false));
    document.getElementById('fs-prev-btn').addEventListener('click', playPrev);
    document.getElementById('fs-like-btn').addEventListener('click', () => { if (state.currentTrack) toggleLike(state.currentTrack); });

    document.getElementById('fs-shuffle-btn').addEventListener('click', () => {
      state.shuffle = !state.shuffle;
      updatePlayerUI();
      showToast(state.shuffle ? 'Shuffle ON' : 'Shuffle OFF');
    });
    document.getElementById('fs-repeat-btn').addEventListener('click', () => {
      const order = ['off', 'all', 'one'];
      state.repeat = order[(order.indexOf(state.repeat) + 1) % order.length];
      updatePlayerUI();
      showToast(state.repeat === 'one' ? 'Repeat One' : state.repeat === 'all' ? 'Repeat All' : 'Repeat Off');
    });
    document.getElementById('fs-autoplay-btn').addEventListener('click', () => {
      state.smartAutoplay = !state.smartAutoplay;
      persistState(false);
      updatePlayerUI();
      showToast(state.smartAutoplay ? 'Smart Autoplay enabled' : 'Smart Autoplay disabled');
    });
    document.getElementById('fs-open-queue-btn').addEventListener('click', () => {
      closeFullScreenPlayer();
      switchMainTab('library');
      switchLibSubTab('queue');
    });
    document.getElementById('fs-open-sleep-btn').addEventListener('click', () => switchFsPanel('eq'));
    document.getElementById('lyrics-retry-btn').addEventListener('click', () => {
      state.lyrics.trackId = null;
      if (state.currentTrack) fetchLyricsForTrack(state.currentTrack);
    });

    const seek = document.getElementById('fs-seek');
    seek.addEventListener('pointerdown', () => { state.isSeeking = true; });
    seek.addEventListener('input', () => {
      if (!state.currentTrack || state.currentTrack.isRadio) return;
      const dur = Number.isFinite(getActiveAudio().duration) ? getActiveAudio().duration : (state.currentTrack.duration || 0);
      document.getElementById('fs-time-cur').textContent = formatTime((Number(seek.value) / 1000) * dur);
    });
    seek.addEventListener('change', () => {
      state.isSeeking = false;
      const el = getActiveAudio();
      if (Number.isFinite(el.duration) && el.duration > 0) seekToSeconds((Number(seek.value) / 1000) * el.duration);
    });
    seek.addEventListener('pointerup', () => { state.isSeeking = false; });

    document.getElementById('fs-volume').addEventListener('input', (e) => {
      state.volume = Number(e.target.value) / 100;
      state.muted = state.volume === 0;
      applyAudioSettings();
    });
    document.getElementById('fs-mute-btn').addEventListener('click', () => {
      state.muted = !state.muted;
      applyAudioSettings();
    });
let touchY = 0;
    const swipeZone = document.getElementById('fs-swipe-zone');
    swipeZone.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
    swipeZone.addEventListener('touchend', (e) => {
      if (e.changedTouches[0].clientY - touchY > 55) closeFullScreenPlayer();
    }, { passive: true });

    document.querySelectorAll('.eq-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = EQ_PRESETS[btn.getAttribute('data-eqp')];
        if (!p) return;
        state.eqGains = [...p];
        syncEqSliderValuesUI();
        document.querySelectorAll('.eq-preset-btn').forEach((b) => {
          const act = b === btn;
          b.className = act ? 'eq-preset-btn py-1.5 rounded-lg bg-elevated accent-ring hairline text-ink' : 'eq-preset-btn py-1.5 rounded-lg bg-obsidian hairline text-silver hover:text-ink';
        });
        showToast(`EQ: ${btn.textContent}`);
      });
    });

    document.getElementById('bass-boost-btn').addEventListener('click', (e) => {
      state.bassBoost = !state.bassBoost;
      e.currentTarget.classList.toggle('accent-ring', state.bassBoost);
      e.currentTarget.classList.toggle('text-ink', state.bassBoost);
      syncWebAudioEQ();
      showToast(state.bassBoost ? 'Bass Boost ON' : 'Bass Boost OFF');
    });

    document.querySelectorAll('.amb-btn').forEach((btn) => {
      btn.addEventListener('click', () => setAmbientLayer(btn.getAttribute('data-amb')));
    });
    document.getElementById('ambient-vol-slider').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.ambientVol = val / 100;
      document.getElementById('ambient-vol-val').textContent = `${val}%`;
      if (ambientBus && audioCtx) ambientBus.gain.setTargetAtTime(state.ambientVol * 0.48, audioCtx.currentTime, 0.05);
    });

    document.querySelectorAll('.spd-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.speed = Number(btn.getAttribute('data-spd'));
        applyAudioSettings();
        showToast(`Playback speed: ${state.speed}x`);
      });
    });

    document.querySelectorAll('.sleep-btn').forEach((btn) => {
      btn.addEventListener('click', () => setSleepTimer(btn.getAttribute('data-sleep')));
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
    });
    document.querySelectorAll('.modal-wrap').forEach((wrap) => {
      wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(wrap.id); });
    });
    document.getElementById('modal-confirm-ok').addEventListener('click', () => {
      const fn = confirmCallback;
      confirmCallback = null;
      closeModal('modal-confirm');
      if (typeof fn === 'function') fn();
    });

    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const typing = tag === 'INPUT' || tag === 'TEXTAREA';
      if (e.key === 'Escape') {
        closeFullScreenPlayer();
        document.querySelectorAll('.modal-wrap.open').forEach((m) => closeModal(m.id));
        if (typing) e.target.blur();
        return;
      }
      if (typing) return;

      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === '/') { e.preventDefault(); switchMainTab('home'); sInput.focus(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(5); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-5); }
      else if (e.key.toLowerCase() === 'n') { playNext(false); }
      else if (e.key.toLowerCase() === 'p') { playPrev(); }
      else if (e.key.toLowerCase() === 'm') {
        state.muted = !state.muted;
        applyAudioSettings();
        showToast(state.muted ? 'Muted' : 'Unmuted');
      }
    });

    window.addEventListener('resize', resizeVizCanvas);
  }
 /* =======================================================================
     15. INITIALIZE ON WINDOW LOAD
     ======================================================================= */
  window.addEventListener('load', () => {
    hydrateStaticIcons();
    initPWA();
    loadPersistedState();
    document.getElementById('quality-btn').textContent = `${state.preferredQuality}K`;
    document.getElementById('moods-expand-btn').textContent = `See all ${MOODS.length}`;

    renderSearchChips();
    renderMoodsDOM();
    renderRadioGenresDOM();
    buildEqSlidersDOM();
    bindAllEvents();
    bindMediaSession();
    applyAudioSettings();
    resizeVizCanvas();
    renderVisualizerLoop();

    // Load curated trending mix immediately (multi-query so it never fails)
    state.activeMoodId = 'bollywood';
    renderMoodsDOM();
    fetchMoodSongs(MOODS[1]);
    loadHomeRadioStrip();
  });
})();
