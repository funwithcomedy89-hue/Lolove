(() => {
  'use strict';

  /* ================= CONFIG & CURATED DATA ================= */
  const STORAGE_KEY = 'noir_pro_state_v2';
  const DEFAULT_MIRRORS = [
    'https://saavn.sumit.co',
    'https://saavn.dev',
    'https://jiosaavn-api-privatecvc2.vercel.app'
  ];
  const RADIO_HOSTS = [
    'https://de1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info'
  ];

  const MOODS = [
    { id: 'late-night', title: 'Late Night', sub: 'Slow & moody', query: 'arijit singh lofi slow', glow: 'rgba(110, 130, 185, 0.18)', tint: 'rgba(110, 130, 185, 0.22)' },
    { id: 'bollywood', title: 'Bollywood Hits', sub: 'Top Hindi tracks', query: 'bollywood top hits 2025', glow: 'rgba(210, 145, 95, 0.16)', tint: 'rgba(210, 145, 95, 0.22)' },
    { id: 'focus', title: 'Deep Focus', sub: 'Instrumental flow', query: 'deep focus ambient instrumental', glow: 'rgba(95, 165, 155, 0.15)', tint: 'rgba(95, 165, 155, 0.22)' },
    { id: 'heartbreak', title: 'Heartbreak', sub: 'Sad & soulful', query: 'sad hindi songs arijit', glow: 'rgba(135, 145, 165, 0.16)', tint: 'rgba(135, 145, 165, 0.22)' },
    { id: 'punjabi', title: 'Punjabi Vibe', sub: 'Bass & grooves', query: 'karan aujla diljit dosanjh', glow: 'rgba(200, 110, 110, 0.16)', tint: 'rgba(200, 110, 110, 0.22)' },
    { id: 'gym', title: 'Gym Mode', sub: 'High BPM energy', query: 'phonk workout energy', glow: 'rgba(220, 95, 95, 0.18)', tint: 'rgba(220, 95, 95, 0.24)' },
    { id: 'retro', title: '90s Retro', sub: 'Golden classics', query: '90s bollywood classics kk', glow: 'rgba(195, 165, 105, 0.16)', tint: 'rgba(195, 165, 105, 0.22)' },
    { id: 'drive', title: 'Long Drive', sub: 'Highway cruise', query: 'long drive hindi english', glow: 'rgba(100, 150, 195, 0.16)', tint: 'rgba(100, 150, 195, 0.22)' },
    { id: 'dhh', title: 'Desi Hip-Hop', sub: 'Bars & beats', query: 'seedhe maut krsna divine', glow: 'rgba(180, 180, 190, 0.14)', tint: 'rgba(180, 180, 190, 0.20)' },
    { id: 'rain', title: 'Rain & Chai', sub: 'Acoustic calm', query: 'acoustic unplugged hindi', glow: 'rgba(100, 140, 150, 0.16)', tint: 'rgba(100, 140, 150, 0.22)' },
    { id: 'global', title: 'Global Pop', sub: 'World charts', query: 'the weeknd billie eilish', glow: 'rgba(175, 130, 160, 0.15)', tint: 'rgba(175, 130, 160, 0.22)' },
    { id: 'sufi', title: 'Sufi & Soul', sub: 'Qawwali & peace', query: 'nusrat fateh ali khan sufi', glow: 'rgba(170, 145, 110, 0.16)', tint: 'rgba(170, 145, 110, 0.22)' }
  ];

  const BUILTIN_RADIO = [
    { id: 'rad-groove', title: 'Groove Salad 24/7', artist: 'SomaFM • Ambient Chill', streamUrl: 'https://ice2.somafm.com/groovesalad-128-mp3', art: './icon.svg', isRadio: true, source: 'LIVE RADIO' },
    { id: 'rad-vapor', title: 'Vaporwaves', artist: 'SomaFM • Late Night Synth', streamUrl: 'https://ice2.somafm.com/vaporwaves-128-mp3', art: './icon.svg', isRadio: true, source: 'LIVE RADIO' },
    { id: 'rad-lofi', title: 'Deep Space One', artist: 'SomaFM • Deep Focus', streamUrl: 'https://ice2.somafm.com/deepspaceone-128-mp3', art: './icon.svg', isRadio: true, source: 'LIVE RADIO' },
    { id: 'rad-paradise', title: 'Radio Paradise Main', artist: 'Eclectic Global Mix', streamUrl: 'https://stream.radioparadise.com/aac-128', art: './icon.svg', isRadio: true, source: 'LIVE RADIO' },
    { id: 'rad-nightride', title: 'Nightride FM', artist: 'Synthwave & Outrun', streamUrl: 'https://stream.nightride.fm/nightride.m4a', art: './icon.svg', isRadio: true, source: 'LIVE RADIO' }
  ];

  const RADIO_GENRES = [
    { label: 'Featured', tag: '' },
    { label: 'Bollywood', tag: 'bollywood' },
    { label: 'Hindi', tag: 'hindi' },
    { label: 'Punjabi', tag: 'punjabi' },
    { label: 'Lofi', tag: 'lofi' },
    { label: 'Pop', tag: 'pop' },
    { label: 'Hip-Hop', tag: 'hiphop' },
    { label: 'Chill', tag: 'chillout' }
  ];

  /* ================= STATE ================= */
  const defaultState = {
    likes: [],
    playlists: [{ id: 'pl-fav', name: 'Midnight Mix', tracks: [] }],
    recent: [],
    favRadios: [],
    quality: '320kbps',
    privacyMode: false,
    customMirror: '',
    eqGains: [0, 0, 0, 0, 0]
  };

  let state = loadState();
  let homeTracks = [];
  let queue = [];
  let queueIndex = -1;
  let currentTrack = null;
  let localTracks = [];
  let shuffle = false;
  let repeatMode = 'off'; // off | all | one
  let playbackSpeed = 1.0;
  let activeLibTab = 'likes';
  let activeRadioGenre = '';
  let activeSheet = null;
  let currentLyrics = [];
  let sleepTimeout = null;
  let sleepEndsAt = 0;
  let deferredInstallPrompt = null;
  let activeMirror = state.customMirror || DEFAULT_MIRRORS[0];
  const searchCache = new Map();
  let searchAbort = null;
  let searchDebounce = null;

  /* ================= DUAL AUDIO ENGINE ================= */
  const audioDirect = new Audio();
  audioDirect.preload = 'auto';

  const audioEq = new Audio();
  audioEq.crossOrigin = 'anonymous';
  audioEq.preload = 'auto';

  let activeAudio = audioDirect;
  let audioCtx = null;
  let analyser = null;
  let eqFilters = [];
  let eqWired = false;
  let vizFrame = null;

  // Independent Ambient Layer Synth
  let ambientNodes = null;
  let ambientType = 'off'; // off | rain | vinyl | drone
  let ambientVolume = 0.25;

  /* ================= DOM REFERENCES ================= */
  const $ = (id) => document.getElementById(id);

  const dom = {
    engineStatus: $('engineStatus'),
    btnPrivacy: $('btnPrivacy'),
    btnInstall: $('btnInstall'),
    searchInput: $('searchInput'),
    btnClearSearch: $('btnClearSearch'),
    moodGrid: $('moodGrid'),
    activeMoodTag: $('activeMoodTag'),
    quickRadioRow: $('quickRadioRow'),
    btnMoreRadio: $('btnMoreRadio'),
    homeSectionTitle: $('homeSectionTitle'),
    btnPlayAllHome: $('btnPlayAllHome'),
    homeStatus: $('homeStatus'),
    trackList: $('trackList'),
    radioSearchInput: $('radioSearchInput'),
    radioGenreRow: $('radioGenreRow'),
    radioFavSection: $('radioFavSection'),
    radioFavList: $('radioFavList'),
    radioSectionTitle: $('radioSectionTitle'),
    radioStatus: $('radioStatus'),
    radioList: $('radioList'),
    libTabs: $('libTabs'),
    libContent: $('libContent'),
    localFileInput: $('localFileInput'),
    qualitySelect: $('qualitySelect'),
    privacyToggleSetting: $('privacyToggleSetting'),
    btnSettingsInstall: $('btnSettingsInstall'),
    mirrorInput: $('mirrorInput'),
    btnSaveMirror: $('btnSaveMirror'),
    btnExportData: $('btnExportData'),
    btnImportTrigger: $('btnImportTrigger'),
    importFileInput: $('importFileInput'),
    btnWipeData: $('btnWipeData'),
    miniPlayer: $('miniPlayer'),
    miniTapArea: $('miniTapArea'),
    miniProgress: $('miniProgress'),
    miniArt: $('miniArt'),
    miniTitle: $('miniTitle'),
    miniArtist: $('miniArtist'),
    btnMiniPlay: $('btnMiniPlay'),
    btnMiniNext: $('btnMiniNext'),
    fullPlayer: $('fullPlayer'),
    btnClosePlayer: $('btnClosePlayer'),
    fpSourceBadge: $('fpSourceBadge'),
    btnAddPlaylist: $('btnAddPlaylist'),
    fpArt: $('fpArt'),
    fpVisualizer: $('fpVisualizer'),
    fpTitle: $('fpTitle'),
    fpArtist: $('fpArtist'),
    btnFpLike: $('btnFpLike'),
    fpSeek: $('fpSeek'),
    fpCurrentTime: $('fpCurrentTime'),
    fpDuration: $('fpDuration'),
    btnShuffle: $('btnShuffle'),
    btnPrev: $('btnPrev'),
    btnPlay: $('btnPlay'),
    btnNext: $('btnNext'),
    btnRepeat: $('btnRepeat'),
    btnOpenLyrics: $('btnOpenLyrics'),
    btnOpenEq: $('btnOpenEq'),
    btnOpenTimer: $('btnOpenTimer'),
    btnCycleSpeed: $('btnCycleSpeed'),
    btnOpenQueue: $('btnOpenQueue'),
    sheetBackdrop: $('sheetBackdrop'),
    sheetModal: $('sheetModal'),
    sheetTitle: $('sheetTitle'),
    btnCloseSheet: $('btnCloseSheet'),
    sheetBody: $('sheetBody'),
    toast: $('toast')
  };

  /* ================= UTILITIES ================= */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...sanitizeImportedState(parsed)
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Storage full or blocked');
    }
  }

  function sanitizeImportedState(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const clean = {};
    if (Array.isArray(obj.likes)) clean.likes = obj.likes.slice(0, 500).filter(isValidTrack);
    if (Array.isArray(obj.recent)) clean.recent = obj.recent.slice(0, 80).filter(isValidTrack);
    if (Array.isArray(obj.favRadios)) clean.favRadios = obj.favRadios.slice(0, 100).filter(isValidTrack);
    if (Array.isArray(obj.playlists)) {
      clean.playlists = obj.playlists.slice(0, 50).map((p) => ({
        id: String(p.id || 'pl-' + Date.now()),
        name: String(p.name || 'Playlist').slice(0, 48),
        tracks: Array.isArray(p.tracks) ? p.tracks.slice(0, 300).filter(isValidTrack) : []
      }));
    }
    if (['320kbps', '160kbps', '96kbps'].includes(obj.quality)) clean.quality = obj.quality;
    if (typeof obj.privacyMode === 'boolean') clean.privacyMode = obj.privacyMode;
    if (typeof obj.customMirror === 'string') clean.customMirror = safeHttpsUrl(obj.customMirror);
    if (Array.isArray(obj.eqGains) && obj.eqGains.length === 5) {
      clean.eqGains = obj.eqGains.map((n) => Math.max(-12, Math.min(12, Number(n) || 0)));
    }
    return clean;
  }

  function isValidTrack(t) {
    return t && typeof t === 'object' && typeof t.id === 'string' && typeof t.title === 'string';
  }

  function safeHttpsUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (trimmed.startsWith('./') || trimmed.startsWith('blob:')) return trimmed;
    try {
      const u = new URL(trimmed.replace(/^http:\/\//i, 'https://'));
      return u.protocol === 'https:' ? u.href : '';
    } catch {
      return '';
    }
  }

  function decodeEntities(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&apos;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  let toastTimer = null;
  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 2400);
  }

  async function fetchWithTimeout(url, timeoutMs = 6500, externalSignal = null) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        throw new DOMException('Aborted', 'AbortError');
      }
      externalSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    try {
      const res = await fetch(url, { signal: ctrl.signal, referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ================= FULL-SONG SEARCH ENGINE ================= */
  function getMirrors() {
    const list = [];
    if (state.customMirror) list.push(state.customMirror.replace(/\/+$/, ''));
    if (activeMirror && !list.includes(activeMirror)) list.push(activeMirror);
    DEFAULT_MIRRORS.forEach((m) => { if (!list.includes(m)) list.push(m); });
    return list;
  }

  function normalizeSaavnTrack(item) {
    const downloads = Array.isArray(item.downloadUrl) ? item.downloadUrl : [];
    const streams = {};
    downloads.forEach((d) => {
      const u = safeHttpsUrl(d.url || d.link);
      if (u && d.quality) streams[d.quality] = u;
    });
    const fallbackStream = streams['320kbps'] || streams['160kbps'] || streams['96kbps'] || Object.values(streams)[0];
    if (!fallbackStream) return null;

    const images = Array.isArray(item.image) ? item.image : [];
    const bestImg = images[images.length - 1];
    const art = safeHttpsUrl(bestImg?.url || bestImg?.link) || './icon.svg';

    let artist = 'Unknown Artist';
    if (item.artists?.primary?.length) {
      artist = item.artists.primary.map((a) => decodeEntities(a.name)).join(', ');
    } else if (typeof item.primaryArtists === 'string' && item.primaryArtists) {
      artist = decodeEntities(item.primaryArtists);
    }

    return {
      id: 'sv-' + String(item.id),
      title: decodeEntities(item.name || item.title || 'Untitled'),
      artist,
      duration: Number(item.duration) || 0,
      art,
      streams,
      streamUrl: fallbackStream,
      isRadio: false,
      corsOk: false,
      source: 'FULL'
    };
  }

  async function searchSaavn(query, signal) {
    const mirrors = getMirrors();
    const encoded = encodeURIComponent(query);
    for (const base of mirrors) {
      try {
        const data = await fetchWithTimeout(`${base}/api/search/songs?query=${encoded}&limit=20`, 5500, signal);
        const results = data?.data?.results || data?.results || [];
        const tracks = results
          .map(normalizeSaavnTrack)
          .filter((t) => t && (t.duration === 0 || t.duration >= 45));
        if (tracks.length) {
          activeMirror = base;
          return tracks;
        }
      } catch (err) {
        if (err.name === 'AbortError' && signal?.aborted) throw err;
      }
    }
    return [];
  }

  async function searchAudius(query, signal) {
    try {
      const host = 'https://discoveryprovider.audius.co';
      const data = await fetchWithTimeout(
        `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=NOIR_PRO`,
        6000,
        signal
      );
      const list = Array.isArray(data?.data) ? data.data : [];
      return list.slice(0, 18).map((item) => ({
        id: 'au-' + String(item.id),
        title: String(item.title || 'Untitled'),
        artist: String(item.user?.name || 'Audius Artist'),
        duration: Number(item.duration) || 0,
        art: safeHttpsUrl(item.artwork?.['480x480'] || item.artwork?.['150x150']) || './icon.svg',
        streamUrl: `${host}/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=NOIR_PRO`,
        isRadio: false,
        corsOk: true,
        source: 'OPEN AUDIO'
      }));
    } catch {
      return [];
    }
  }

  async function searchFullSongs(query, titleLabel) {
    const q = query.trim();
    if (!q) return;
    if (searchAbort) searchAbort.abort();
    searchAbort = new AbortController();

    dom.homeSectionTitle.textContent = titleLabel || `Results for "${q}"`;
    dom.homeStatus.textContent = 'Finding full-length tracks...';
    dom.homeStatus.classList.remove('hidden');

    const cacheKey = q.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 300000) {
      homeTracks = cached.tracks;
      dom.homeStatus.classList.add('hidden');
      renderTrackList(dom.trackList, homeTracks);
      return;
    }

    try {
      let tracks = await searchSaavn(q, searchAbort.signal);
      if (!tracks.length) {
        tracks = await searchAudius(q, searchAbort.signal);
      }
      homeTracks = tracks;
      if (tracks.length) {
        searchCache.set(cacheKey, { ts: Date.now(), tracks });
        dom.homeStatus.classList.add('hidden');
        dom.engineStatus.textContent = 'Connected';
      } else {
        dom.homeStatus.textContent = 'No full streams found right now. Try another song or check Radio.';
      }
      renderTrackList(dom.trackList, homeTracks);
    } catch (err) {
      if (err.name === 'AbortError') return;
      dom.homeStatus.textContent = 'Connection slow. Tap a mood or try again.';
    }
  }

  /* ================= RADIO ENGINE ================= */
  async function fetchRadioStations(tag = '', search = '') {
    dom.radioStatus.textContent = 'Tuning live HTTPS stations...';
    dom.radioStatus.classList.remove('hidden');
    dom.radioList.innerHTML = '';

    if (!tag && !search) {
      dom.radioStatus.classList.add('hidden');
      dom.radioSectionTitle.textContent = 'Featured 24/7 Stations';
      renderTrackList(dom.radioList, BUILTIN_RADIO, true);
      return;
    }

    dom.radioSectionTitle.textContent = search ? `Stations for "${search}"` : `${tag.toUpperCase()} Live Radio`;
    const params = new URLSearchParams({
      limit: '24',
      order: 'clickcount',
      reverse: 'true',
      hidebroken: 'true',
      is_https: 'true'
    });
    if (tag) params.set('tag', tag);
    if (search) params.set('name', search);

    for (const host of RADIO_HOSTS) {
      try {
        const list = await fetchWithTimeout(`${host}/json/stations/search?${params.toString()}`, 5500);
        if (!Array.isArray(list)) continue;
        const stations = list
          .filter((s) => {
            const url = safeHttpsUrl(s.url_resolved || s.url);
            if (!url) return false;
            if (/\.(m3u8|pls|asx)(\?|$)/i.test(url)) return false;
            return s.lastcheckok === 1;
          })
          .slice(0, 18)
          .map((s) => ({
            id: 'rad-' + String(s.stationuuid),
            title: String(s.name || 'Live Radio').trim(),
            artist: [s.country, s.codec, s.bitrate ? `${s.bitrate}k` : ''].filter(Boolean).join(' • ') || 'Live FM',
            streamUrl: safeHttpsUrl(s.url_resolved || s.url),
            art: safeHttpsUrl(s.favicon) || './icon.svg',
            isRadio: true,
            corsOk: false,
            source: 'LIVE RADIO'
          }));

        dom.radioStatus.classList.add('hidden');
        if (stations.length) {
          renderTrackList(dom.radioList, stations, true);
        } else {
          dom.radioStatus.textContent = 'No compatible stations found for that filter.';
          dom.radioStatus.classList.remove('hidden');
        }
        return;
      } catch {
        // try next mirror
      }
    }

    dom.radioStatus.textContent = 'Radio directory busy. Showing built-in stations.';
    renderTrackList(dom.radioList, BUILTIN_RADIO, true);
  }
/* ================= AUDIO PLAYBACK & EQ ================= */
  function resolveStreamUrl(track) {
    if (track.streams) {
      return track.streams[state.quality] || track.streams['160kbps'] || track.streams['320kbps'] || track.streamUrl;
    }
    return track.streamUrl;
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function wireEqPipeline() {
    if (eqWired) return true;
    const ctx = ensureAudioContext();
    if (!ctx) return false;
    try {
      const src = ctx.createMediaElementSource(audioEq);
      const freqs = [60, 230, 910, 3600, 14000];
      eqFilters = freqs.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.0;
        f.gain.value = state.eqGains[idx] || 0;
        return f;
      });
      analyser = ctx.createAnalyser();
      analyser.fftSize = 64;

      let node = src;
      eqFilters.forEach((f) => {
        node.connect(f);
        node = f;
      });
      node.connect(analyser);
      analyser.connect(ctx.destination);
      eqWired = true;
      return true;
    } catch {
      return false;
    }
  }

  function stopBothPlayers() {
    audioDirect.pause();
    audioEq.pause();
  }

  function playTrack(track, newQueue = null, startIndex = -1) {
    if (!track) return;
    if (Array.isArray(newQueue)) {
      queue = [...newQueue];
      queueIndex = startIndex >= 0 ? startIndex : queue.findIndex((t) => t.id === track.id);
    } else if (queueIndex < 0 || queue[queueIndex]?.id !== track.id) {
      const existing = queue.findIndex((t) => t.id === track.id);
      if (existing >= 0) queueIndex = existing;
      else {
        queue.push(track);
        queueIndex = queue.length - 1;
      }
    }

    currentTrack = track;
    currentLyrics = [];
    const url = resolveStreamUrl(track);
    if (!url) {
      showToast('Stream unavailable');
      return;
    }

    stopBothPlayers();
    const useEq = Boolean(track.isLocal || track.corsOk) && wireEqPipeline();
    activeAudio = useEq ? audioEq : audioDirect;
    activeAudio.src = url;
    activeAudio.playbackRate = track.isRadio ? 1.0 : playbackSpeed;
    activeAudio.play().then(() => {
      updatePlayerUI();
      updateMediaSession();
      recordRecent(track);
      startVisualizer();
    }).catch(() => {
      if (useEq) {
        // Automatic fallback to Direct Stream if CORS rejected
        activeAudio = audioDirect;
        activeAudio.src = url;
        activeAudio.playbackRate = track.isRadio ? 1.0 : playbackSpeed;
        activeAudio.play().catch(() => showToast('Tap Play again to start stream'));
      } else {
        showToast('Unable to play this stream');
      }
      updatePlayerUI();
    });

    dom.miniPlayer.classList.remove('hidden');
    updatePlayerUI();
    highlightActiveTrackRows();
  }

  function togglePlayPause() {
    if (!currentTrack) return;
    if (activeAudio.paused) {
      if (activeAudio === audioEq) ensureAudioContext();
      activeAudio.play().catch(() => showToast('Stream interrupted'));
    } else {
      activeAudio.pause();
    }
    updatePlayerUI();
  }

  function playNext(auto = false) {
    if (!queue.length) return;
    if (currentTrack?.isRadio) return;
    if (auto && repeatMode === 'one') {
      activeAudio.currentTime = 0;
      activeAudio.play().catch(() => {});
      return;
    }
    let nextIdx = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      do { nextIdx = Math.floor(Math.random() * queue.length); } while (nextIdx === queueIndex);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all' || !auto) nextIdx = 0;
      else return;
    }
    queueIndex = nextIdx;
    playTrack(queue[queueIndex]);
  }

  function playPrev() {
    if (!queue.length) return;
    if (!currentTrack?.isRadio && activeAudio.currentTime > 4) {
      activeAudio.currentTime = 0;
      return;
    }
    queueIndex = (queueIndex - 1 + queue.length) % queue.length;
    playTrack(queue[queueIndex]);
  }

  function bindAudioEvents(elAudio) {
    elAudio.addEventListener('timeupdate', () => {
      if (elAudio !== activeAudio || !currentTrack) return;
      if (currentTrack.isRadio) {
        dom.fpCurrentTime.textContent = 'LIVE';
        dom.fpDuration.textContent = '24/7';
        dom.miniProgress.style.width = '100%';
        return;
      }
      const cur = elAudio.currentTime || 0;
      const dur = elAudio.duration || currentTrack.duration || 0;
      dom.fpCurrentTime.textContent = fmtTime(cur);
      dom.fpDuration.textContent = fmtTime(dur);
      if (dur > 0) {
        const pct = Math.min(100, (cur / dur) * 100);
        dom.fpSeek.value = pct;
        dom.miniProgress.style.width = `${pct}%`;
      }
      syncActiveLyric(cur);
    });

    elAudio.addEventListener('play', updatePlayerUI);
    elAudio.addEventListener('pause', updatePlayerUI);
    elAudio.addEventListener('ended', () => {
      if (elAudio === activeAudio) playNext(true);
    });
    elAudio.addEventListener('error', () => {
      if (elAudio !== activeAudio || !currentTrack) return;
      if (elAudio === audioEq) {
        // Fallback silently to direct
        activeAudio = audioDirect;
        activeAudio.src = resolveStreamUrl(currentTrack);
        activeAudio.play().catch(() => showToast('Stream failed to load'));
      } else {
        showToast('Stream unavailable — skipping');
      }
    });
  }

  bindAudioEvents(audioDirect);
  bindAudioEvents(audioEq);

  /* ================= VISUALIZER ================= */
  function startVisualizer() {
    if (vizFrame) cancelAnimationFrame(vizFrame);
    const canvas = dom.fpVisualizer;
    const ctx = canvas.getContext('2d');
    const bars = 28;
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let phase = 0;

    function draw() {
      vizFrame = requestAnimationFrame(draw);
      if (!dom.fullPlayer.classList.contains('open')) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const isPlaying = !activeAudio.paused;
      const barW = (canvas.width / bars) - 4;
      phase += isPlaying ? 0.09 : 0.015;

      let useRealFft = false;
      if (activeAudio === audioEq && analyser && isPlaying) {
        analyser.getByteFrequencyData(data);
        useRealFft = data.some((v) => v > 4);
      }

      for (let i = 0; i < bars; i++) {
        let ratio = 0.1;
        if (useRealFft) {
          ratio = Math.max(0.08, data[i % data.length] / 255);
        } else if (isPlaying) {
          ratio = 0.16 + Math.abs(Math.sin(phase + i * 0.42)) * 0.55 * (1 - Math.abs(i - bars / 2) / (bars * 0.7));
        }
        const h = Math.max(3, ratio * (canvas.height - 6));
        const x = i * (barW + 4) + 2;
        const y = (canvas.height - h) / 2;
        ctx.fillStyle = isPlaying ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.roundRect(x, y, barW, h, 3);
        ctx.fill();
      }
    }
    draw();
  }

  /* ================= AMBIENT LAYER SYNTH ================= */
  function stopAmbient() {
    if (!ambientNodes) return;
    try {
      ambientNodes.stopFns.forEach((fn) => fn());
      ambientNodes.gain.disconnect();
    } catch {}
    ambientNodes = null;
  }

  function startAmbient(type) {
    stopAmbient();
    ambientType = type;
    if (type === 'off') return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.value = ambientVolume;
    master.connect(ctx.destination);
    const stopFns = [];

    if (type === 'rain' || type === 'vinyl') {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'rain') {
          last = (last + 0.03 * white) / 1.03;
          out[i] = last * 3.2;
        } else {
          out[i] = Math.random() < 0.002 ? (Math.random() * 1.4 - 0.7) : white * 0.04;
        }
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = type === 'rain' ? 'lowpass' : 'bandpass';
      filter.frequency.value = type === 'rain' ? 900 : 1800;

      noise.connect(filter);
      filter.connect(master);
      noise.start();
      stopFns.push(() => noise.stop());
    } else if (type === 'drone') {
      [110, 164.81, 220].forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0.14;
        osc.connect(g);
        g.connect(master);
        osc.start();
        stopFns.push(() => osc.stop());
      });
    }

    ambientNodes = { gain: master, stopFns };
  }

  /* ================= SYNCED LYRICS (LRCLIB) ================= */
  function parseLrc(lrcText) {
    const lines = [];
    const regex = /\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\](.*)/;
    lrcText.split('\n').forEach((raw) => {
      const m = raw.match(regex);
      if (m) {
        const time = Number(m[1]) * 60 + Number(m[2]);
        const text = m[3].trim();
        if (text) lines.push({ time, text });
      }
    });
    return lines;
  }

  async function openLyricsSheet() {
    if (!currentTrack || currentTrack.isRadio) {
      showToast('Lyrics available for songs');
      return;
    }
    openSheet('Lyrics');
    dom.sheetBody.innerHTML = '';
    dom.sheetBody.appendChild(el('div', 'status-line', 'Searching synced lyrics...'));

    try {
      const cleanTitle = currentTrack.title.replace(/\(.*?\)|\[.*?\]/g, '').trim();
      const firstArtist = currentTrack.artist.split(',')[0].trim();
      const q = encodeURIComponent(`${cleanTitle} ${firstArtist}`);
      const results = await fetchWithTimeout(`https://lrclib.net/api/search?q=${q}`, 6000);

      dom.sheetBody.innerHTML = '';
      if (!Array.isArray(results) || !results.length) {
        dom.sheetBody.appendChild(el('div', 'status-line', 'Lyrics not found for this song.'));
        return;
      }

      const best = results.find((r) => r.syncedLyrics) || results[0];
      if (best.syncedLyrics) {
        currentLyrics = parseLrc(best.syncedLyrics);
        currentLyrics.forEach((line, idx) => {
          const row = el('div', 'lyric-line', line.text);
          row.dataset.index = String(idx);
          row.addEventListener('click', () => {
            if (!currentTrack.isRadio) {
              activeAudio.currentTime = line.time;
              showToast(`Jumped to ${fmtTime(line.time)}`);
            }
          });
          dom.sheetBody.appendChild(row);
        });
        syncActiveLyric(activeAudio.currentTime || 0);
      } else if (best.plainLyrics) {
        best.plainLyrics.split('\n').forEach((line) => {
          dom.sheetBody.appendChild(el('div', 'lyric-line', line || ' '));
        });
      } else {
        dom.sheetBody.appendChild(el('div', 'status-line', 'Instrumental or lyrics unavailable.'));
      }
    } catch {
      dom.sheetBody.innerHTML = '';
      dom.sheetBody.appendChild(el('div', 'status-line', 'Could not fetch lyrics right now.'));
    }
  }

  function syncActiveLyric(currentTime) {
    if (activeSheet !== 'Lyrics' || !currentLyrics.length) return;
    let activeIdx = -1;
    for (let i = 0; i < currentLyrics.length; i++) {
      if (currentTime >= currentLyrics[i].time) activeIdx = i;
      else break;
    }
    const rows = dom.sheetBody.querySelectorAll('.lyric-line');
    rows.forEach((row, idx) => {
      const isNow = idx === activeIdx;
      row.classList.toggle('active', isNow);
      if (isNow) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
/* ================= LIBRARY, LIKES & PLAYLISTS ================= */
  function isLiked(track) {
    if (!track) return false;
    const pool = track.isRadio ? state.favRadios : state.likes;
    return pool.some((t) => t.id === track.id);
  }

  function toggleLike(track) {
    if (!track) return;
    const pool = track.isRadio ? state.favRadios : state.likes;
    const idx = pool.findIndex((t) => t.id === track.id);
    if (idx >= 0) {
      pool.splice(idx, 1);
      showToast('Removed from saved');
    } else {
      pool.unshift({ ...track });
      showToast(track.isRadio ? 'Station saved' : 'Added to Liked');
    }
    saveState();
    updatePlayerUI();
    renderFavRadios();
    if (activeLibTab === 'likes') renderLibrary();
  }

  function recordRecent(track) {
    if (state.privacyMode || track.isLocal) return;
    state.recent = [track, ...state.recent.filter((t) => t.id !== track.id)].slice(0, 40);
    saveState();
  }

  function renderLibrary() {
    dom.libContent.innerHTML = '';
    if (activeLibTab === 'likes') {
      if (!state.likes.length) {
        dom.libContent.appendChild(el('div', 'empty-box', 'Tap the heart on any song to save it here.'));
        return;
      }
      const list = el('div', 'track-list');
      renderTrackList(list, state.likes);
      dom.libContent.appendChild(list);
    } else if (activeLibTab === 'recent') {
      if (state.privacyMode) {
        dom.libContent.appendChild(el('div', 'empty-box', 'Privacy Mode is ON — history is paused.'));
        return;
      }
      if (!state.recent.length) {
        dom.libContent.appendChild(el('div', 'empty-box', 'Songs you play will appear here.'));
        return;
      }
      const list = el('div', 'track-list');
      renderTrackList(list, state.recent);
      dom.libContent.appendChild(list);
    } else if (activeLibTab === 'local') {
      const wrap = el('div', 'empty-box');
      wrap.appendChild(el('div', '', 'Play offline MP3, FLAC, WAV or M4A files with full 5-band EQ & FFT visualizer.'));
      const btn = el('button', 'pill-btn', 'Import Audio Files');
      btn.addEventListener('click', () => dom.localFileInput.click());
      wrap.appendChild(btn);
      dom.libContent.appendChild(wrap);

      if (localTracks.length) {
        const list = el('div', 'track-list');
        list.style.marginTop = '14px';
        renderTrackList(list, localTracks);
        dom.libContent.appendChild(list);
      }
    } else if (activeLibTab === 'playlists') {
      const topRow = el('div', 'section-head');
      topRow.appendChild(el('h2', '', 'Your Playlists'));
      const createBtn = el('button', 'pill-btn subtle', '+ New Playlist');
      createBtn.addEventListener('click', () => {
        const name = prompt('Playlist name:');
        if (!name || !name.trim()) return;
        state.playlists.unshift({ id: 'pl-' + Date.now(), name: name.trim().slice(0, 40), tracks: [] });
        saveState();
        renderLibrary();
      });
      topRow.appendChild(createBtn);
      dom.libContent.appendChild(topRow);

      state.playlists.forEach((pl) => {
        const card = el('div', 'settings-card');
        const head = el('div', 'setting-row');
        const info = el('div');
        info.appendChild(el('div', 'setting-title', pl.name));
        info.appendChild(el('div', 'setting-desc', `${pl.tracks.length} songs`));

        const actions = el('div', 'btn-group');
        if (pl.tracks.length) {
          const playBtn = el('button', 'pill-btn', 'Play');
          playBtn.addEventListener('click', () => playTrack(pl.tracks[0], pl.tracks, 0));
          actions.appendChild(playBtn);
        }
        const delBtn = el('button', 'pill-btn danger', 'Delete');
        delBtn.addEventListener('click', () => {
          state.playlists = state.playlists.filter((p) => p.id !== pl.id);
          saveState();
          renderLibrary();
        });
        actions.appendChild(delBtn);

        head.append(info, actions);
        card.appendChild(head);

        if (pl.tracks.length) {
          const list = el('div', 'track-list');
          renderTrackList(list, pl.tracks);
          card.appendChild(list);
        }
        dom.libContent.appendChild(card);
      });
    }
  }

  /* ================= UI RENDERERS ================= */
  function renderMoods() {
    dom.moodGrid.innerHTML = '';
    MOODS.forEach((m, i) => {
      const btn = el('button', 'mood-card' + (i === 0 ? ' active' : ''));
      btn.style.setProperty('--card-tint', m.tint);
      btn.appendChild(el('div', 'mood-title', m.title));
      btn.appendChild(el('div', 'mood-sub', m.sub));
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mood-card').forEach((c) => c.classList.remove('active'));
        btn.classList.add('active');
        document.documentElement.style.setProperty('--mood-glow', m.glow);
        dom.activeMoodTag.textContent = m.title;
        dom.searchInput.value = '';
        dom.btnClearSearch.classList.add('hidden');
        searchFullSongs(m.query, m.title);
      });
      dom.moodGrid.appendChild(btn);
    });
  }

  function renderQuickRadio() {
    dom.quickRadioRow.innerHTML = '';
    BUILTIN_RADIO.forEach((station) => {
      const btn = el('button', 'radio-pill');
      btn.appendChild(el('span', 'live-dot'));
      btn.appendChild(el('span', '', station.title));
      btn.addEventListener('click', () => playTrack(station, BUILTIN_RADIO));
      dom.quickRadioRow.appendChild(btn);
    });
  }

  function renderRadioGenres() {
    dom.radioGenreRow.innerHTML = '';
    RADIO_GENRES.forEach((g, idx) => {
      const btn = el('button', 'chip-btn' + (idx === 0 ? ' active' : ''), g.label);
      btn.addEventListener('click', () => {
        dom.radioGenreRow.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeRadioGenre = g.tag;
        dom.radioSearchInput.value = '';
        fetchRadioStations(g.tag, '');
      });
      dom.radioGenreRow.appendChild(btn);
    });
  }

  function renderFavRadios() {
    if (!state.favRadios.length) {
      dom.radioFavSection.classList.add('hidden');
      return;
    }
    dom.radioFavSection.classList.remove('hidden');
    renderTrackList(dom.radioFavList, state.favRadios, true);
  }

  function renderTrackList(container, tracks, isRadioList = false) {
    container.innerHTML = '';
    tracks.forEach((track, idx) => {
      const row = el('div', 'track-row' + (currentTrack?.id === track.id ? ' playing' : ''));
      row.dataset.id = track.id;

      const img = el('img', 'track-art');
      img.src = track.art || './icon.svg';
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => { img.src = './icon.svg'; };

      const info = el('div', 'track-info');
      info.appendChild(el('div', 'track-title', track.title));
      const sub = el('div', 'track-sub');
      sub.appendChild(el('span', '', track.artist));
      const metaBadge = track.isRadio ? 'LIVE' : (track.duration ? fmtTime(track.duration) : track.source || 'FULL');
      sub.appendChild(el('span', 'badge-mini', metaBadge));
      info.appendChild(sub);

      const actions = el('div', 'track-actions');
      const likeBtn = el('button', 'icon-btn like-btn' + (isLiked(track) ? ' liked' : ''));
      likeBtn.setAttribute('aria-label', 'Save');
      likeBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
      likeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleLike(track);
        likeBtn.classList.toggle('liked', isLiked(track));
      });
      actions.appendChild(likeBtn);

      if (!isRadioList) {
        const qBtn = el('button', 'icon-btn', '+');
        qBtn.title = 'Add to Queue';
        qBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          queue.push(track);
          showToast('Added to Up Next');
        });
        actions.appendChild(qBtn);
      }

      row.append(img, info, actions);
      row.addEventListener('click', () => playTrack(track, tracks, idx));
      container.appendChild(row);
    });
  }

  function highlightActiveTrackRows() {
    document.querySelectorAll('.track-row').forEach((row) => {
      row.classList.toggle('playing', currentTrack && row.dataset.id === currentTrack.id);
    });
  }

  function updatePlayerUI() {
    if (!currentTrack) return;
    const isPlaying = !activeAudio.paused;
    const playIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    const pauseIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';

    dom.miniArt.src = currentTrack.art || './icon.svg';
    dom.miniTitle.textContent = currentTrack.title;
    dom.miniArtist.textContent = currentTrack.artist;
    dom.btnMiniPlay.innerHTML = isPlaying ? pauseIcon : playIcon;

    dom.fpArt.src = currentTrack.art || './icon.svg';
    dom.fpTitle.textContent = currentTrack.title;
    dom.fpArtist.textContent = currentTrack.artist;
    dom.btnPlay.innerHTML = isPlaying ? pauseIcon : playIcon;
    dom.btnFpLike.classList.toggle('liked', isLiked(currentTrack));

    const modeTag = currentTrack.isRadio
      ? 'LIVE RADIO'
      : activeAudio === audioEq
        ? 'STUDIO EQ ACTIVE'
        : `${state.quality.toUpperCase()} FULL`;
    dom.fpSourceBadge.textContent = modeTag;
    dom.fpSeek.disabled = Boolean(currentTrack.isRadio);

    dom.btnShuffle.classList.toggle('active', shuffle);
    dom.btnRepeat.classList.toggle('active', repeatMode !== 'off');
    dom.btnRepeat.title = `Repeat: ${repeatMode}`;
  }

  function updateMediaSession() {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.isRadio ? 'NOIR Live Radio' : 'NOIR PRO',
        artwork: [{ src: currentTrack.art || './icon.svg', sizes: '512x512', type: 'image/png' }]
      });
      navigator.mediaSession.setActionHandler('play', () => activeAudio.play().catch(() => {}));
      navigator.mediaSession.setActionHandler('pause', () => activeAudio.pause());
      navigator.mediaSession.setActionHandler('previoustrack', playPrev);
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (!currentTrack.isRadio && Number.isFinite(details.seekTime)) {
          activeAudio.currentTime = details.seekTime;
        }
      });
    } catch {}
  }
/* ================= SHEETS (EQ, QUEUE, TIMER, PLAYLIST, INSTALL) ================= */
  function openSheet(title) {
    activeSheet = title;
    dom.sheetTitle.textContent = title;
    dom.sheetBackdrop.classList.remove('hidden');
    dom.sheetModal.classList.remove('hidden');
  }

  function closeSheet() {
    activeSheet = null;
    dom.sheetBackdrop.classList.add('hidden');
    dom.sheetModal.classList.add('hidden');
  }

  function openEqSheet() {
    openSheet('Studio EQ & Ambient');
    dom.sheetBody.innerHTML = '';

    const note = el('div', 'setting-desc',
      activeAudio === audioEq
        ? '5-Band Studio EQ is live on this track.'
        : 'EQ applies live to Local & Open Audio tracks. Ambient Layer works on all streams.'
    );
    dom.sheetBody.appendChild(note);

    const grid = el('div', 'eq-grid');
    const labels = ['60Hz', '230Hz', '910Hz', '3.6k', '14k'];
    labels.forEach((lbl, i) => {
      const band = el('div', 'eq-band');
      const valText = el('div', 'eq-label', `${state.eqGains[i] > 0 ? '+' : ''}${state.eqGains[i]}dB`);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '-12';
      input.max = '12';
      input.step = '1';
      input.value = String(state.eqGains[i]);
      input.addEventListener('input', () => {
        const v = Number(input.value);
        state.eqGains[i] = v;
        valText.textContent = `${v > 0 ? '+' : ''}${v}dB`;
        if (eqFilters[i]) eqFilters[i].gain.value = v;
        saveState();
      });
      band.append(valText, input, el('div', 'eq-label', lbl));
      grid.appendChild(band);
    });
    dom.sheetBody.appendChild(grid);

    const ambTitle = el('div', 'setting-title', 'Ambient Background Layer');
    ambTitle.style.marginBottom = '10px';
    dom.sheetBody.appendChild(ambTitle);

    const ambRow = el('div', 'chip-row');
    [
      { id: 'off', label: 'Off' },
      { id: 'rain', label: 'Soft Rain' },
      { id: 'vinyl', label: 'Vinyl Crackle' },
      { id: 'drone', label: 'Focus Drone' }
    ].forEach((a) => {
      const b = el('button', 'chip-btn' + (ambientType === a.id ? ' active' : ''), a.label);
      b.addEventListener('click', () => {
        ambRow.querySelectorAll('.chip-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        startAmbient(a.id);
        dom.btnOpenEq.classList.toggle('active', ambientType !== 'off');
      });
      ambRow.appendChild(b);
    });
    dom.sheetBody.appendChild(ambRow);

    const volWrap = el('div', 'setting-col');
    volWrap.appendChild(el('div', 'setting-desc', 'Ambient Mix Volume'));
    const vol = document.createElement('input');
    vol.type = 'range';
    vol.className = 'seek-slider';
    vol.min = '0.05';
    vol.max = '0.7';
    vol.step = '0.05';
    vol.value = String(ambientVolume);
    vol.style.marginTop = '8px';
    vol.addEventListener('input', () => {
      ambientVolume = Number(vol.value);
      if (ambientNodes) ambientNodes.gain.value = ambientVolume;
    });
    volWrap.appendChild(vol);
    dom.sheetBody.appendChild(volWrap);
  }

  function openQueueSheet() {
    openSheet(`Up Next (${queue.length})`);
    dom.sheetBody.innerHTML = '';
    if (!queue.length) {
      dom.sheetBody.appendChild(el('div', 'status-line', 'Queue is empty.'));
      return;
    }
    const list = el('div', 'track-list');
    renderTrackList(list, queue);
    dom.sheetBody.appendChild(list);
  }

  function openTimerSheet() {
    openSheet('Sleep Timer');
    dom.sheetBody.innerHTML = '';
    const row = el('div', 'chip-row');
    [0, 15, 30, 45, 60].forEach((mins) => {
      const btn = el('button', 'chip-btn', mins === 0 ? 'Off' : `${mins} min`);
      btn.addEventListener('click', () => {
        clearTimeout(sleepTimeout);
        sleepEndsAt = 0;
        if (mins > 0) {
          sleepEndsAt = Date.now() + mins * 60000;
          sleepTimeout = setTimeout(() => {
            stopBothPlayers();
            stopAmbient();
            dom.btnOpenTimer.textContent = 'Timer';
            dom.btnOpenTimer.classList.remove('active');
            showToast('Sleep timer stopped playback');
          }, mins * 60000);
          dom.btnOpenTimer.textContent = `${mins}m`;
          dom.btnOpenTimer.classList.add('active');
          showToast(`Sleep timer set for ${mins} min`);
        } else {
          dom.btnOpenTimer.textContent = 'Timer';
          dom.btnOpenTimer.classList.remove('active');
          showToast('Sleep timer off');
        }
        closeSheet();
      });
      row.appendChild(btn);
    });
    dom.sheetBody.appendChild(row);
    if (sleepEndsAt > Date.now()) {
      const rem = Math.ceil((sleepEndsAt - Date.now()) / 60000);
      dom.sheetBody.appendChild(el('div', 'status-line', `Stops in ~${rem} min`));
    }
  }

  function openAddToPlaylistSheet() {
    if (!currentTrack || currentTrack.isRadio) {
      showToast('Select a song first');
      return;
    }
    openSheet('Add to Playlist');
    dom.sheetBody.innerHTML = '';
    state.playlists.forEach((pl) => {
      const row = el('div', 'setting-row');
      row.style.cursor = 'pointer';
      row.appendChild(el('div', 'setting-title', pl.name));
      row.appendChild(el('span', 'muted-tag', `${pl.tracks.length} songs`));
      row.addEventListener('click', () => {
        if (!pl.tracks.some((t) => t.id === currentTrack.id)) {
          pl.tracks.push({ ...currentTrack });
          saveState();
          showToast(`Added to ${pl.name}`);
        } else {
          showToast('Already in playlist');
        }
        closeSheet();
      });
      dom.sheetBody.appendChild(row);
    });
  }

  async function triggerInstall() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') showToast('Installing NOIR...');
      deferredInstallPrompt = null;
      return;
    }
    openSheet('Install NOIR App');
    dom.sheetBody.innerHTML = '';
    const box = el('div', 'setting-desc');
    box.style.lineHeight = '1.7';
    box.textContent = 'Open your browser menu (3 dots on Chrome / Share on Safari) and tap "Install app" or "Add to Home screen" to launch NOIR fullscreen without browser bars.';
    dom.sheetBody.appendChild(box);
  }

  /* ================= EVENTS & BOOT ================= */
  function bindEvents() {
    // Bottom nav
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        btn.classList.add('active');
        $(btn.dataset.view).classList.add('active');
        if (btn.dataset.view === 'viewLibrary') renderLibrary();
        if (btn.dataset.view === 'viewRadio' && !dom.radioList.children.length) {
          fetchRadioStations(activeRadioGenre, '');
        }
      });
    });

    dom.btnMoreRadio.addEventListener('click', () => {
      document.querySelector('.nav-btn[data-view="viewRadio"]').click();
    });

    // Search
    dom.searchInput.addEventListener('input', () => {
      const q = dom.searchInput.value.trim();
      dom.btnClearSearch.classList.toggle('hidden', !q);
      clearTimeout(searchDebounce);
      if (!q) return;
      searchDebounce = setTimeout(() => searchFullSongs(q), 380);
    });

    dom.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && dom.searchInput.value.trim()) {
        clearTimeout(searchDebounce);
        searchFullSongs(dom.searchInput.value.trim());
      }
    });

    dom.btnClearSearch.addEventListener('click', () => {
      dom.searchInput.value = '';
      dom.btnClearSearch.classList.add('hidden');
      searchFullSongs(MOODS[0].query, MOODS[0].title);
    });

    dom.btnPlayAllHome.addEventListener('click', () => {
      if (homeTracks.length) playTrack(homeTracks[0], homeTracks, 0);
    });

    // Radio search
    let radTimer = null;
    dom.radioSearchInput.addEventListener('input', () => {
      clearTimeout(radTimer);
      const q = dom.radioSearchInput.value.trim();
      radTimer = setTimeout(() => fetchRadioStations('', q), 420);
    });

    // Library tabs
    dom.libTabs.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.libTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeLibTab = btn.dataset.tab;
        renderLibrary();
      });
    });

    // Local audio files
    dom.localFileInput.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      files.forEach((f, idx) => {
        localTracks.unshift({
          id: 'loc-' + Date.now() + '-' + idx,
          title: f.name.replace(/\.[^/.]+$/, ''),
          artist: 'Local Offline File',
          duration: 0,
          art: './icon.svg',
          streamUrl: URL.createObjectURL(f),
          isLocal: true,
          corsOk: true,
          isRadio: false,
          source: 'LOCAL'
        });
      });
      if (files.length) {
        showToast(`Loaded ${files.length} local file(s)`);
        renderLibrary();
      }
      dom.localFileInput.value = '';
    });

    // Player controls
    dom.miniTapArea.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      dom.fullPlayer.classList.add('open');
      dom.fullPlayer.setAttribute('aria-hidden', 'false');
    });

    dom.btnClosePlayer.addEventListener('click', () => {
      dom.fullPlayer.classList.remove('open');
      dom.fullPlayer.setAttribute('aria-hidden', 'true');
    });

    dom.btnMiniPlay.addEventListener('click', (e) => { e.stopPropagation(); togglePlayPause(); });
    dom.btnMiniNext.addEventListener('click', (e) => { e.stopPropagation(); playNext(false); });
    dom.btnPlay.addEventListener('click', togglePlayPause);
    dom.btnNext.addEventListener('click', () => playNext(false));
    dom.btnPrev.addEventListener('click', playPrev);
    dom.btnFpLike.addEventListener('click', () => toggleLike(currentTrack));

    dom.fpSeek.addEventListener('input', () => {
      if (!currentTrack || currentTrack.isRadio) return;
      const dur = activeAudio.duration || currentTrack.duration || 0;
      if (dur > 0) activeAudio.currentTime = (Number(dom.fpSeek.value) / 100) * dur;
    });

    dom.btnShuffle.addEventListener('click', () => {
      shuffle = !shuffle;
      updatePlayerUI();
      showToast(shuffle ? 'Shuffle On' : 'Shuffle Off');
    });

    dom.btnRepeat.addEventListener('click', () => {
      repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
      updatePlayerUI();
      showToast(`Repeat: ${repeatMode.toUpperCase()}`);
    });

    dom.btnCycleSpeed.addEventListener('click', () => {
      const speeds = [0.75, 1.0, 1.25, 1.5];
      playbackSpeed = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length];
      if (!currentTrack?.isRadio) activeAudio.playbackRate = playbackSpeed;
      dom.btnCycleSpeed.textContent = `${playbackSpeed}x`;
    });

    dom.btnOpenLyrics.addEventListener('click', openLyricsSheet);
    dom.btnOpenEq.addEventListener('click', openEqSheet);
    dom.btnOpenTimer.addEventListener('click', openTimerSheet);
    dom.btnOpenQueue.addEventListener('click', openQueueSheet);
    dom.btnAddPlaylist.addEventListener('click', openAddToPlaylistSheet);

    dom.btnCloseSheet.addEventListener('click', closeSheet);
    dom.sheetBackdrop.addEventListener('click', closeSheet);

    // Privacy & Settings
    const syncPrivacy = () => {
      dom.btnPrivacy.classList.toggle('active', state.privacyMode);
      dom.privacyToggleSetting.checked = state.privacyMode;
    };
    dom.btnPrivacy.addEventListener('click', () => {
      state.privacyMode = !state.privacyMode;
      saveState();
      syncPrivacy();
      showToast(state.privacyMode ? 'Privacy Mode ON' : 'Privacy Mode OFF');
    });
    dom.privacyToggleSetting.addEventListener('change', () => {
      state.privacyMode = dom.privacyToggleSetting.checked;
      saveState();
      syncPrivacy();
    });
    syncPrivacy();

    dom.qualitySelect.value = state.quality;
    dom.qualitySelect.addEventListener('change', () => {
      state.quality = dom.qualitySelect.value;
      saveState();
      showToast(`Quality set to ${state.quality}`);
    });

    dom.mirrorInput.value = state.customMirror;
    dom.btnSaveMirror.addEventListener('click', () => {
      const clean = safeHttpsUrl(dom.mirrorInput.value);
      state.customMirror = clean;
      if (clean) activeMirror = clean;
      saveState();
      showToast(clean ? 'Custom mirror saved' : 'Using default mirrors');
    });

    dom.btnExportData.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'noir-backup.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    dom.btnImportTrigger.addEventListener('click', () => dom.importFileInput.click());
    dom.importFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          state = { ...structuredClone(defaultState), ...sanitizeImportedState(parsed) };
          saveState();
          renderFavRadios();
          renderLibrary();
          showToast('Backup restored');
        } catch {
          showToast('Invalid backup file');
        }
      };
      reader.readAsText(file);
      dom.importFileInput.value = '';
    });

    dom.btnWipeData.addEventListener('click', () => {
      if (!confirm('Erase all likes, playlists and settings?')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = structuredClone(defaultState);
      renderFavRadios();
      renderLibrary();
      showToast('All local data cleared');
    });

    // Install PWA
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
    });
    dom.btnInstall.addEventListener('click', triggerInstall);
    dom.btnSettingsInstall.addEventListener('click', triggerInstall);

    // Keyboard shortcuts (desktop/tablet)
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'n') playNext(false);
      else if (e.key === 'p') playPrev();
      else if (e.key === '/') { e.preventDefault(); dom.searchInput.focus(); }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
      });
    }
  }

  function init() {
    renderMoods();
    renderQuickRadio();
    renderRadioGenres();
    renderFavRadios();
    bindEvents();
    registerServiceWorker();
    searchFullSongs(MOODS[0].query, MOODS[0].title);
  }

  init();
})();
