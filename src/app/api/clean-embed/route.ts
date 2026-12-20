import { NextRequest, NextResponse } from 'next/server';
import {
  fetchUpstreamPlayerData
} from '@/lib/upstreamCache';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawImdb = (sp.get('imdb') || '').trim();
  const hasRealImdb = /^tt\d{6,10}$/.test(rawImdb) && !/^tt88\d{5}$/.test(rawImdb);
  const imdb = hasRealImdb ? rawImdb : '';
  const tmdbId = (sp.get('tmdb') || '').trim();
  const type = sp.get('type') === 'tv' ? 'tv' : 'movie';
  const season = sp.get('s') || '1';
  const episode = sp.get('e') || '1';
  const dur = (sp.get('dur') || '0').trim() || '0';
  const fallbackTitle = (sp.get('title') || '').trim() || 'IMovie 4K Cinema';
  const fallbackBackdrop = (sp.get('backdrop') || '').trim();
  const serverIndex = Number(sp.get('srv') || '0') || 0;
  const startTime = Number(sp.get('t') || '0') || 0;
  const isWarm = sp.get('warm') === '1';

  try {
    if (isWarm) {
      const warmed = imdb
        ? await fetchUpstreamPlayerData(imdb, type, season, episode, fallbackTitle, fallbackBackdrop).catch(() => null)
        : null;
      return NextResponse.json(
        { ok: true, warmed: true, streams: warmed ? warmed.streams.length : 0 },
        { headers: { 'Cache-Control': 'public, max-age=300' } }
      );
    }

    const primaryId = imdb || tmdbId;
    if (!primaryId) {
      return new NextResponse(
        '<!doctype html><html><body style="margin:0;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif"><p>Judul ini belum memiliki sumber video aktif.</p></body></html>',
        { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    const playerData = imdb
      ? await fetchUpstreamPlayerData(imdb, type, season, episode, fallbackTitle, fallbackBackdrop)
      : {
          title: fallbackTitle,
          backdrop: fallbackBackdrop,
          streams: [],
          tracks: [],
          fetchedAt: Date.now()
        };
    const { title, backdrop, streams } = playerData;

    const reqOrigin = request.nextUrl.origin.startsWith('https://')
      ? request.nextUrl.origin
      : 'https://imovie.web.id';
    const subQueryPath = `/api/sub-real?imdb=${encodeURIComponent(imdb)}&tmdb=${encodeURIComponent(tmdbId)}&type=${type}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}&dur=${encodeURIComponent(dur)}`;
    const absSubIndoUrl = `${reqOrigin}${subQueryPath}&lang=id`;
    const subEmbedParams = `sub_url=${encodeURIComponent(absSubIndoUrl)}&sub_label=${encodeURIComponent('Bahasa Indonesia')}`;
    const vidlinkSubParams = `sub_file=${encodeURIComponent(absSubIndoUrl)}&sub_label=${encodeURIComponent('Bahasa Indonesia')}`;

    const buildFallbackChain = (): string[] => {
      const chain: string[] = [];

      if (tmdbId) {
        chain.push(
          type === 'tv'
            ? `https://multiembed.mov/?video_id=${encodeURIComponent(tmdbId)}&tmdb=1&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}&${subEmbedParams}`
            : `https://multiembed.mov/?video_id=${encodeURIComponent(tmdbId)}&tmdb=1&${subEmbedParams}`
        );
      }
      if (imdb) {
        chain.push(
          type === 'tv'
            ? `https://multiembed.mov/?video_id=${encodeURIComponent(imdb)}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}&${subEmbedParams}`
            : `https://multiembed.mov/?video_id=${encodeURIComponent(imdb)}&${subEmbedParams}`
        );
      }
      chain.push(
        type === 'tv'
          ? `https://vsembed.ru/embed/tv/${encodeURIComponent(primaryId)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}?ds_lang=id&${subEmbedParams}`
          : `https://vsembed.ru/embed/movie/${encodeURIComponent(primaryId)}?ds_lang=id&${subEmbedParams}`
      );
      if (imdb) {
        chain.push(
          type === 'tv'
            ? `https://www.2embed.cc/embedtv/${encodeURIComponent(imdb)}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
            : `https://www.2embed.cc/embed/${encodeURIComponent(imdb)}`
        );
      }
      if (tmdbId) {
        chain.push(
          type === 'tv'
            ? `https://vidlink.pro/tv/${encodeURIComponent(tmdbId)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}?autoplay=true&primaryColor=e11d2e&${vidlinkSubParams}`
            : `https://vidlink.pro/movie/${encodeURIComponent(tmdbId)}?autoplay=true&primaryColor=e11d2e&${vidlinkSubParams}`
        );
      }
      return [...new Set(chain)];
    };

    const fallbackChain =
      serverIndex === 1
        ? [
            type === 'tv'
              ? `https://vsembed.ru/embed/tv/${encodeURIComponent(primaryId)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}?ds_lang=id&${subEmbedParams}`
              : `https://vsembed.ru/embed/movie/${encodeURIComponent(primaryId)}?ds_lang=id&${subEmbedParams}`,
            ...(tmdbId
              ? [
                  type === 'tv'
                    ? `https://multiembed.mov/?video_id=${encodeURIComponent(tmdbId)}&tmdb=1&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}&${subEmbedParams}`
                    : `https://multiembed.mov/?video_id=${encodeURIComponent(tmdbId)}&tmdb=1&${subEmbedParams}`
                ]
              : []),
            ...(imdb
              ? [
                  type === 'tv'
                    ? `https://www.2embed.cc/embedtv/${encodeURIComponent(imdb)}&s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
                    : `https://www.2embed.cc/embed/${encodeURIComponent(imdb)}`
                ]
              : [])
          ]
        : buildFallbackChain();

    const fallbackEmbedUrl = fallbackChain[0];

    const streamsJson = JSON.stringify(streams);
    const tracksJson = JSON.stringify([
      {
        label: 'Bahasa Indonesia',
        src: `${subQueryPath}&lang=id`,
        lang: 'id',
        default: true
      },
      {
        label: 'English',
        src: `${subQueryPath}&lang=en`,
        lang: 'en',
        default: false
      }
    ]);

    const cleanPageHtml = `<!DOCTYPE html>
<html lang="id" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title.replace(/</g, '&lt;')} · Ad-Shield Cinema Player</title>
  <script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-user-select: none; }
    html, body {
      width: 100%;
      height: 100%;
      background: #000;
      color: #fff;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
      overflow: hidden;
    }
    #stage {
      position: relative;
      width: 100%;
      height: 100%;
      background: #000;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #backdrop {
      position: absolute;
      inset: 0;
      background-image: url('${backdrop}');
      background-size: cover;
      background-position: center;
      opacity: 0.78;
      transition: opacity 0.4s ease;
      pointer-events: none;
    }
    #backdrop.hidden { opacity: 0; }
    video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #000;
      cursor: pointer;
    }
    /* Native subtitle cues styling matching clean dark translucent caption box */
    video::cue {
      color: #ffffff !important;
      background-color: rgba(8, 8, 8, 0.75) !important;
      text-shadow: none !important;
      font-family: "Roboto", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
      font-weight: 400 !important;
      font-size: clamp(15px, 2.2vw, 24px) !important;
      line-height: 1.4 !important;
    }
    /* Custom Clean Translucent Dark Box Subtitle Overlay */
    #custom-sub-container {
      position: absolute;
      left: 16px;
      right: 16px;
      bottom: 46px;
      z-index: 50;
      display: flex;
      justify-content: center;
      align-items: center;
      pointer-events: none;
      transition: bottom 0.2s ease;
    }
    #custom-sub-box {
      display: inline-block;
      max-width: min(88%, 920px);
      padding: 4px 12px;
      background-color: rgba(8, 8, 8, 0.75);
      border-radius: 5px;
      border: none;
      color: #ffffff;
      font-family: "Roboto", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: clamp(15px, 2.2vw, 24px);
      font-weight: 400;
      line-height: 1.4;
      letter-spacing: 0.005em;
      text-align: center;
      text-shadow: none;
      box-sizing: border-box;
      transition: font-size 0.15s ease, color 0.15s ease, background-color 0.15s ease;
    }
    #custom-sub-box.hidden {
      display: none;
    }
    /* Top Liquid Glass Bar */
    #top-bar {
      position: absolute;
      top: 12px;
      left: 14px;
      right: 14px;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      pointer-events: none;
      transition: opacity 0.3s ease;
    }
    .glass-pill {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(20, 22, 30, 0.82);
      border: 1px solid rgba(255, 255, 255, 0.22);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      font-size: 11.5px;
      font-weight: 600;
      color: #fff;
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);
    }
    .server-btn, .sub-size-btn {
      cursor: pointer;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.18);
      background: rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.85);
      font-size: 11px;
      font-weight: 600;
      transition: all 0.18s ease;
    }
    .server-btn:hover, .sub-size-btn:hover {
      background: rgba(255,255,255,0.22);
      color: #fff;
    }
    .server-btn.active {
      background: linear-gradient(135deg, #0a84ff, #5ac8fa);
      border-color: rgba(255,255,255,0.5);
      color: #fff;
      box-shadow: 0 0 14px rgba(10, 132, 255, 0.6);
    }
    .sub-size-btn.active {
      background: linear-gradient(135deg, #10b981, #059669);
      border-color: rgba(255,255,255,0.55);
      color: #fff;
      box-shadow: 0 0 12px rgba(16, 185, 129, 0.55);
    }
    .color-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      border: 2px solid rgba(255,255,255,0.45);
      cursor: pointer;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .color-dot:hover, .color-dot.active {
      transform: scale(1.2);
      border-color: #fff;
    }
    /* Center Play Button */
    #center-play {
      position: absolute;
      z-index: 25;
      width: 78px;
      height: 78px;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 255, 255, 0.45);
      background: rgba(20, 24, 34, 0.72);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 16px 40px rgba(0,0,0,0.75), inset 0 1px 1px rgba(255,255,255,0.4);
      transition: transform 0.2s ease, opacity 0.25s ease, background 0.2s ease;
    }
    #center-play:hover {
      transform: scale(1.08);
      background: rgba(10, 132, 255, 0.85);
    }
    #center-play.hidden {
      opacity: 0;
      pointer-events: none;
    }
    /* Loading Spinner */
    #spinner {
      position: absolute;
      z-index: 24;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      border: 4px solid rgba(255,255,255,0.2);
      border-top-color: #38bdf8;
      animation: spin 0.8s linear infinite;
      pointer-events: none;
    }
    #spinner.hidden { display: none; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div id="stage">
    <div id="backdrop"></div>
    <video id="video-player" controls playsinline preload="auto" crossorigin="anonymous">
      <track label="Bahasa Indonesia" kind="subtitles" srclang="id" src="${subQueryPath}&lang=id" default />
      <track label="English" kind="subtitles" srclang="en" src="${subQueryPath}&lang=en" />
    </video>

    <!-- Custom Configurable Subtitle Overlay -->
    <div id="custom-sub-container">
      <div id="custom-sub-box" class="hidden"></div>
    </div>

    <div id="top-bar">
      <div class="glass-pill">
        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 8px #34d399;"></span>
        <span id="stream-status-text">${title.replace(/</g, '&lt;')}</span>
      </div>

      <button type="button" id="fs-btn" class="glass-pill" aria-label="Layar penuh" style="cursor:pointer;font-size:13px;padding:5px 11px;">⛶</button>
      <button type="button" id="gear-btn" class="glass-pill" aria-label="Pengaturan" style="cursor:pointer;font-size:15px;padding:5px 11px;">⚙</button>
      <div id="settings-panel" style="display:none;position:absolute;top:44px;right:0;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:auto;">
        <div class="glass-pill" id="sub-size-controls" style="gap:4px;padding:4px 8px;">
          <span style="font-size:11px;color:rgba(255,255,255,0.75);margin-right:2px;">Ukuran Sub:</span>
          <button type="button" class="sub-size-btn" data-size="18px" data-key="small">Kecil</button>
          <button type="button" class="sub-size-btn active" data-size="24px" data-key="medium">Standar</button>
          <button type="button" class="sub-size-btn" data-size="32px" data-key="large">Besar</button>
          <button type="button" class="sub-size-btn" data-size="40px" data-key="xlarge">Jumbo</button>
          <span style="width:1px;height:14px;background:rgba(255,255,255,0.2);margin:0 3px;"></span>
          <button type="button" class="sub-bg-btn active" data-bg="0.75" style="cursor:pointer;padding:4px 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.16);color:#fff;font-size:10.5px;font-weight:600;">Kotak Gelap</button>
          <button type="button" class="sub-bg-btn" data-bg="0" style="cursor:pointer;padding:4px 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.8);font-size:10.5px;font-weight:600;">Tanpa Kotak</button>
          <span style="width:1px;height:14px;background:rgba(255,255,255,0.2);margin:0 3px;"></span>
          <button type="button" class="color-dot active" data-color="#ffffff" title="Putih Jernih" style="background:#ffffff;"></button>
          <button type="button" class="color-dot" data-color="#ffd60a" title="Kuning Bioskop" style="background:#ffd60a;"></button>
          <button type="button" class="color-dot" data-color="#38bdf8" title="Biru Cyan" style="background:#38bdf8;"></button>
        </div>

        <div class="glass-pill" id="sub-sync-controls" style="gap:4px;padding:4px 8px;">
          <span style="font-size:11px;color:rgba(255,255,255,0.75);margin-right:2px;">Sub Indo:</span>
          <button type="button" class="sub-size-btn" id="sub-delay-minus" title="Mundurkan Subtitle 1 Detik">-1s</button>
          <span id="sub-delay-label" style="font-size:11px;min-width:34px;text-align:center;color:#fff;">0.0s</span>
          <button type="button" class="sub-size-btn" id="sub-delay-plus" title="Majukan Subtitle 1 Detik">+1s</button>
          <span style="width:1px;height:14px;background:rgba(255,255,255,0.2);margin:0 3px;"></span>
          <button type="button" class="sub-size-btn active" id="sub-lang-id" title="Subtitle Bahasa Indonesia">ID</button>
          <button type="button" class="sub-size-btn" id="sub-lang-en" title="English Subtitles">EN</button>
          <button type="button" class="sub-size-btn" id="sub-lang-off" title="Matikan Subtitle">Off</button>
          <span style="width:1px;height:14px;background:rgba(255,255,255,0.2);margin:0 3px;"></span>
          <button type="button" class="sub-size-btn" id="sub-pause-toggle" title="Jeda atau Lanjutkan Penghitung Waktu Subtitle">Timer</button>
          <button type="button" class="sub-size-btn" id="sub-skip-back" title="Mundur 10 Detik">-10s</button>
          <span id="sub-time-label" style="font-size:11px;min-width:38px;text-align:center;color:#38bdf8;font-family:monospace;font-weight:700;">00:00</span>
          <button type="button" class="sub-size-btn" id="sub-skip-fwd" title="Maju 10 Detik">+10s</button>
        </div>

        <div class="glass-pill" id="quality-mode-controls" style="gap:4px;padding:4px 8px;">
          <span style="font-size:11px;color:#38bdf8;margin-right:2px;">Mode:</span>
          <button type="button" class="server-btn active" data-qmode="auto" title="Adaptive Bitrate Otomatis (Bebas Buffering)">Auto Anti-Buffer</button>
          <button type="button" class="server-btn" data-qmode="720" title="Hemat Kuota & Super Lancar">720p Cepat</button>
          <button type="button" class="server-btn" data-qmode="max" title="Kualitas Tertinggi 1080p HD">1080p HD</button>
        </div>

        <div class="glass-pill" id="server-switcher" style="gap:4px;padding:4px 6px;"></div>
        <div class="glass-pill" id="fallback-server-switcher" style="display:none;gap:4px;padding:4px 8px;">
          <span style="font-size:11px;color:rgba(255,255,255,0.7);margin-right:2px;">Ganti Embed:</span>
        </div>
      </div>
    </div>

    <div id="spinner"></div>

    <button id="center-play" type="button" aria-label="Play Movie">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" style="margin-left:3px;">
        <path d="M6 4l15 8-15 8V4z"></path>
      </svg>
    </button>
  </div>

  <script>
    (function() {
      // Strict anti-popup & anti-redirect guard
      window.open = function() {
        return { closed: false, focus: function(){}, blur: function(){}, close: function(){}, location: { href: '' } };
      };

      const streams = ${streamsJson};
      const tracks = ${tracksJson};
      const fallbackUrl = ${JSON.stringify(fallbackEmbedUrl)};
      const fallbackChain = ${JSON.stringify(fallbackChain)};
      const initialStartTime = ${startTime};
      let currentIdx = Math.min(${serverIndex}, Math.max(0, streams.length - 1));
      let fallbackChainIdx = 0;
      let hls = null;

      const stage = document.getElementById('stage');
      const video = document.getElementById('video-player');
      const backdrop = document.getElementById('backdrop');
      const centerPlay = document.getElementById('center-play');
      const spinner = document.getElementById('spinner');
      const switcher = document.getElementById('server-switcher');
      const statusText = document.getElementById('stream-status-text');
      const subBox = document.getElementById('custom-sub-box');
      const sizeBtns = document.querySelectorAll('#sub-size-controls .sub-size-btn');
      const bgBtns = document.querySelectorAll('.sub-bg-btn');
      const colorDots = document.querySelectorAll('.color-dot');

      // Default clean translucent dark caption box (24px regular white on rgba(8, 8, 8, 0.75))
      let currentSubSize = '24px';
      let currentSubColor = '#ffffff';
      let currentSubBgOpacity = 0.75;

      try {
        const savedSize = localStorage.getItem('imovie_sub_size_v2');
        const savedColor = localStorage.getItem('imovie_sub_color_v2');
        const savedBg = localStorage.getItem('imovie_sub_bg_v2');
        if (savedSize) currentSubSize = savedSize;
        if (savedColor) currentSubColor = savedColor;
        if (savedBg !== null && !isNaN(parseFloat(savedBg))) currentSubBgOpacity = parseFloat(savedBg);
      } catch (e) {}

      function applySubStyle() {
        subBox.style.fontSize = 'clamp(15px, 2.2vw, ' + currentSubSize + ')';
        subBox.style.color = currentSubColor;
        if (currentSubBgOpacity > 0.05) {
          subBox.style.backgroundColor = 'rgba(8, 8, 8, ' + currentSubBgOpacity + ')';
          subBox.style.padding = '4px 12px';
          subBox.style.borderRadius = '5px';
          subBox.style.textShadow = 'none';
        } else {
          subBox.style.backgroundColor = 'transparent';
          subBox.style.padding = '2px 6px';
          subBox.style.textShadow = '-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 2px 6px rgba(0,0,0,0.92)';
        }

        sizeBtns.forEach(function(btn) {
          if (btn.getAttribute('data-size') === currentSubSize) {
            btn.classList.add('active');
          } else {
            btn.classList.remove('active');
          }
        });

        bgBtns.forEach(function(btn) {
          const val = parseFloat(btn.getAttribute('data-bg') || '0.75');
          const isAct = Math.abs(val - currentSubBgOpacity) < 0.15;
          btn.style.background = isAct ? 'linear-gradient(135deg, #10b981, #059669)' : 'rgba(255,255,255,0.06)';
          btn.style.borderColor = isAct ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.18)';
        });

        colorDots.forEach(function(dot) {
          if (dot.getAttribute('data-color') === currentSubColor) {
            dot.classList.add('active');
          } else {
            dot.classList.remove('active');
          }
        });
      }

      sizeBtns.forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          currentSubSize = btn.getAttribute('data-size') || '24px';
          try { localStorage.setItem('imovie_sub_size_v2', currentSubSize); } catch (err) {}
          applySubStyle();
          if (subBox.classList.contains('hidden')) {
            subBox.textContent = 'Anginnya kencang sekali.';
            subBox.classList.remove('hidden');
            setTimeout(function() {
              updateActiveCueText();
            }, 2200);
          }
          try {
            window.parent.postMessage({ type: 'IMOVIE_SUB_CHANGED', size: currentSubSize, color: currentSubColor, bgOpacity: currentSubBgOpacity }, '*');
          } catch (err) {}
        });
      });

      bgBtns.forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          currentSubBgOpacity = parseFloat(btn.getAttribute('data-bg') || '0.75');
          try { localStorage.setItem('imovie_sub_bg_v2', String(currentSubBgOpacity)); } catch (err) {}
          applySubStyle();
          if (subBox.classList.contains('hidden')) {
            subBox.textContent = 'Anginnya kencang sekali.';
            subBox.classList.remove('hidden');
            setTimeout(function() {
              updateActiveCueText();
            }, 2200);
          }
          try {
            window.parent.postMessage({ type: 'IMOVIE_SUB_CHANGED', size: currentSubSize, color: currentSubColor, bgOpacity: currentSubBgOpacity }, '*');
          } catch (err) {}
        });
      });

      colorDots.forEach(function(dot) {
        dot.addEventListener('click', function(e) {
          e.stopPropagation();
          currentSubColor = dot.getAttribute('data-color') || '#ffffff';
          try { localStorage.setItem('imovie_sub_color_v2', currentSubColor); } catch (err) {}
          applySubStyle();
          try {
            window.parent.postMessage({ type: 'IMOVIE_SUB_CHANGED', size: currentSubSize, color: currentSubColor, bgOpacity: currentSubBgOpacity }, '*');
          } catch (err) {}
        });
      });

      window.addEventListener('message', function(ev) {
        const d = ev && ev.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'PLAYER_EVENT' && d.data) {
          const reported = typeof d.data.currentTime === 'number' && isFinite(d.data.currentTime)
            ? d.data.currentTime
            : (typeof d.data.player_progress === 'number' && isFinite(d.data.player_progress) ? d.data.player_progress : null);
          if (reported !== null && reported >= 0) {
            fallbackLiveClock = true;
            fallbackElapsed = reported;
          }
          const st = String(d.data.event || d.data.player_status || '').toLowerCase();
          if (st === 'play' || st === 'playing' || st === 'timeupdate') {
            isFallbackPlaying = true;
          } else if (st === 'pause' || st === 'paused' || st === 'ended') {
            isFallbackPlaying = false;
          }
          try { if (window.parent && window.parent !== window) window.parent.postMessage(d, '*'); } catch (err) {}
          updateActiveCueText();
          return;
        }
        if (d.type === 'MEDIA_DATA' && d.data && typeof d.data === 'object') {
          const entry = ${JSON.stringify(tmdbId)} ? d.data[${JSON.stringify(tmdbId)}] : null;
          const watched = entry && entry.progress && entry.progress.watched;
          if (typeof watched === 'number' && isFinite(watched) && watched >= 0) {
            fallbackLiveClock = true;
            fallbackElapsed = watched;
            isFallbackPlaying = true;
            updateActiveCueText();
          }
          try { if (window.parent && window.parent !== window) window.parent.postMessage(d, '*'); } catch (err) {}
          return;
        }
        if (d.type === 'PLAYER_TITLE' || d.type === 'TV_INFO' || d.type === 'MEDIA_NOT_FOUND') {
          try { if (window.parent && window.parent !== window) window.parent.postMessage(d, '*'); } catch (err) {}
          return;
        }
        if (d.type === 'IMOVIE_SUB_CONFIG') {
          if (d.size) currentSubSize = d.size;
          if (d.color) currentSubColor = d.color;
          if (typeof d.bgOpacity === 'number') currentSubBgOpacity = d.bgOpacity;
          if (typeof d.delay === 'number' && typeof setSubDelay === 'function') setSubDelay(d.delay);
          applySubStyle();
          if (d.previewText && subBox.classList.contains('hidden')) {
            subBox.textContent = d.previewText;
            subBox.classList.remove('hidden');
            setTimeout(function() {
              updateActiveCueText();
            }, 2200);
          }
        }
      });

      applySubStyle();

      let cues = [];
      let subDelay = 0;
      let subLang = 'id';
      let lastCueKey = '';
      let isFallbackMode = false;
      let fallbackHasEmbeddedSubs = false;
      let manualFallbackOverlay = false;
      let fallbackLiveClock = false;
      let fallbackElapsed = initialStartTime > 0 ? initialStartTime : 0;
      let fallbackTimer = null;
      let isFallbackPlaying = false;

      const timeLabel = document.getElementById('sub-time-label');
      const pauseToggle = document.getElementById('sub-pause-toggle');
      const skipBackBtn = document.getElementById('sub-skip-back');
      const skipFwdBtn = document.getElementById('sub-skip-fwd');

      function fmtClock(sec) {
        const total = Math.max(0, Math.floor(sec));
        const m = Math.floor(total / 60);
        const s = total % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
      }

      if (pauseToggle) {
        pauseToggle.addEventListener('click', function(e) {
          e.stopPropagation();
          manualFallbackOverlay = true;
          isFallbackPlaying = !isFallbackPlaying;
          pauseToggle.textContent = isFallbackPlaying ? '⏸ Jeda' : '▶ Putar';
          pauseToggle.classList.toggle('active', !isFallbackPlaying);
          updateActiveCueText();
        });
      }
      if (skipBackBtn) {
        skipBackBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          if (isFallbackMode) {
            fallbackElapsed = Math.max(0, fallbackElapsed - 10);
            updateActiveCueText();
          } else if (video) {
            video.currentTime = Math.max(0, video.currentTime - 10);
          }
        });
      }
      if (skipFwdBtn) {
        skipFwdBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          if (isFallbackMode) {
            fallbackElapsed += 10;
            updateActiveCueText();
          } else if (video) {
            video.currentTime += 10;
          }
        });
      }

      try {
        const sd = parseFloat(localStorage.getItem('imovie_sub_delay_' + ${JSON.stringify(imdb)}) || '0');
        if (isFinite(sd)) subDelay = sd;
        const sl = localStorage.getItem('imovie_sub_lang');
        if (sl === 'id' || sl === 'en' || sl === 'off') subLang = sl;
      } catch (e) {}

      const delayLabel = document.getElementById('sub-delay-label');
      const langBtns = { id: document.getElementById('sub-lang-id'), en: document.getElementById('sub-lang-en'), off: document.getElementById('sub-lang-off') };

      function refreshSyncUi() {
        delayLabel.textContent = (subDelay >= 0 ? '+' : '') + subDelay.toFixed(1) + 's';
        Object.keys(langBtns).forEach(function(k) {
          if (k === subLang) langBtns[k].classList.add('active'); else langBtns[k].classList.remove('active');
        });
      }

      function parseTs(s) {
        s = s.trim().replace(',', '.');
        const p = s.split(':').map(Number);
        if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
        if (p.length === 2) return p[0] * 60 + p[1];
        return p[0];
      }

      function parseVttText(txt) {
        const out = [];
        txt.split(String.fromCharCode(13)).join('').split(String.fromCharCode(10) + String.fromCharCode(10)).forEach(function(block) {
          const lines = block.split(String.fromCharCode(10));
          const i = lines.findIndex(function(l) { return l.indexOf('-->') !== -1; });
          if (i === -1) return;
          const parts = lines[i].split('-->');
          const a = parseTs(parts[0]);
          const b = parseTs(parts[1].trim().split(' ')[0]);
          const body = lines.slice(i + 1).join(String.fromCharCode(10)).replace(/<[^>]+>/g, '').trim();
          if (body && isFinite(a) && isFinite(b)) out.push({ s: a, e: b, t: body });
        });
        return out;
      }

      function syncNativeTracks() {
        try {
          if (!video || !video.textTracks || !video.textTracks.length) return;
          var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
          var isFs = (!!fsEl && fsEl !== stage) || !!video.webkitDisplayingFullscreen;
          for (var t = 0; t < video.textTracks.length; t++) {
            var trk = video.textTracks[t];
            if (subLang === 'off') {
              trk.mode = 'disabled';
            } else if (trk.language === subLang) {
              trk.mode = isFs ? 'showing' : 'hidden';
            } else {
              trk.mode = 'disabled';
            }
          }
        } catch (e) {}
      }
      document.addEventListener('fullscreenchange', syncNativeTracks);
      document.addEventListener('webkitfullscreenchange', syncNativeTracks);

      function loadSubs() {
        cues = [];
        lastCueKey = '';
        subBox.classList.add('hidden');
        if (subLang === 'off') {
          syncNativeTracks();
          return;
        }
        const tr = tracks.find(function(x) { return x.lang === subLang; });
        if (!tr) return;
        fetch(tr.src).then(function(r) { return r.ok ? r.text() : ''; }).then(function(txt) {
          cues = txt ? parseVttText(txt) : [];
          updateActiveCueText();
          if (cues.length > 0) {
            var orig = statusText.textContent;
            statusText.textContent = 'Subtitle ' + (subLang === 'id' ? 'Indonesia' : 'English') + ' Aktif (' + cues.length + ' dialog)';
            setTimeout(function() {
              if (statusText.textContent.indexOf('Subtitle ') === 0) {
                statusText.textContent = orig;
              }
            }, 5000);
          } else {
            statusText.textContent = 'Subtitle ' + subLang.toUpperCase() + ' belum tersedia untuk judul ini';
          }
          syncNativeTracks();
        }).catch(function() {});
      }

      function setSubDelay(v) {
        subDelay = Math.max(-30, Math.min(30, Math.round(v * 10) / 10));
        try { localStorage.setItem('imovie_sub_delay_' + ${JSON.stringify(imdb)}, String(subDelay)); } catch (e) {}
        lastCueKey = '';
        refreshSyncUi();
        updateActiveCueText();
      }

      document.getElementById('sub-delay-minus').addEventListener('click', function(e) { e.stopPropagation(); setSubDelay(subDelay - 1.0); });
      document.getElementById('sub-delay-plus').addEventListener('click', function(e) { e.stopPropagation(); setSubDelay(subDelay + 1.0); });
      subBox.parentElement.addEventListener('dblclick', function() { setSubDelay(0); });
      Object.keys(langBtns).forEach(function(k) {
        langBtns[k].addEventListener('click', function(e) {
          e.stopPropagation();
          subLang = k;
          try { localStorage.setItem('imovie_sub_lang', k); } catch (err) {}
          refreshSyncUi();
          loadSubs();
        });
      });

      // Keyboard: [ / ] adjust sync by 0.5s (like desktop players)
      window.addEventListener('keydown', function(e) {
        if (e.key === '[') setSubDelay(subDelay - 0.5);
        if (e.key === ']') setSubDelay(subDelay + 0.5);
      });

      function updateActiveCueText() {
        try {
          if (subLang === 'off' || !cues.length) { subBox.classList.add('hidden'); return; }
          if (isFallbackMode && fallbackHasEmbeddedSubs && !manualFallbackOverlay) {
            subBox.classList.add('hidden');
            return;
          }
          const curTime = isFallbackMode ? fallbackElapsed : (video ? video.currentTime : 0);
          if (timeLabel) timeLabel.textContent = fmtClock(curTime);
          const now = curTime - subDelay;
          const texts = [];
          let key = '';
          for (let i = 0; i < cues.length; i++) {
            const c = cues[i];
            if (c.s > now + 1) break;
            if (now >= c.s && now <= c.e) { texts.push(c.t); key += i + ','; }
          }
          if (key === lastCueKey) return;
          lastCueKey = key;
          if (texts.length) {
            subBox.innerHTML = texts.map(function(x) { return x.split(String.fromCharCode(10)).map(function(l) { return l.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }).join('<br/>'); }).join('<br/>');
            subBox.classList.remove('hidden');
          } else {
            subBox.classList.add('hidden');
          }
        } catch (e) {}
      }

      function enableDefaultTrack() {
        if (!cues.length && subLang !== 'off' && !loadSubs._started) { loadSubs._started = true; loadSubs(); }
      }

      refreshSyncUi();
      // Defer subtitle fetch by 150ms so the initial HLS video segment gets 100% network priority
      setTimeout(loadSubs, 150);
      setInterval(updateActiveCueText, 120);
      video.addEventListener('seeked', function() { lastCueKey = ''; updateActiveCueText(); });

      function renderButtons() {
        switcher.innerHTML = '';
        streams.forEach((s, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'server-btn' + (idx === currentIdx ? ' active' : '');
          btn.textContent = s.name;
          btn.onclick = function(e) {
            e.stopPropagation();
            loadStream(idx, true);
          };
          switcher.appendChild(btn);
        });
      }

      function loadFallbackIframe(chainIdx) {
        spinner.classList.add('hidden');
        centerPlay.classList.add('hidden');
        backdrop.classList.add('hidden');
        if (video) video.style.display = 'none';

        var useIdx = (typeof chainIdx === 'number') ? chainIdx : 0;
        var url = fallbackChain[useIdx] || fallbackUrl;

        isFallbackMode = true;
        fallbackHasEmbeddedSubs = /sub_url=|sub_file=/i.test(url);
        manualFallbackOverlay = false;
        fallbackLiveClock = false;
        isFallbackPlaying = false;
        fallbackElapsed = initialStartTime > 0 ? initialStartTime : 0;
        subBox.classList.add('hidden');
        if (pauseToggle) {
          pauseToggle.textContent = '▶ Putar';
          pauseToggle.classList.add('active');
        }
        statusText.textContent = fallbackHasEmbeddedSubs
          ? 'Subtitle Indonesia bawaan player aktif dan sinkron otomatis'
          : 'Tekan ▶ Putar (menu ⚙) saat film mulai agar subtitle sinkron';
        if (fallbackTimer) clearInterval(fallbackTimer);
        fallbackTimer = setInterval(function() {
          if (isFallbackPlaying && !fallbackLiveClock) {
            fallbackElapsed += 0.25;
            updateActiveCueText();
          }
        }, 250);

        var existingIfr = document.getElementById('fallback-embed-frame');
        if (existingIfr) existingIfr.remove();

        var fbSwitcher = document.getElementById('fallback-server-switcher');
        if (fbSwitcher) {
          fbSwitcher.style.display = 'flex';
          while (fbSwitcher.children.length > 1) fbSwitcher.removeChild(fbSwitcher.lastChild);
          fallbackChain.forEach(function(u, i) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'server-btn' + (i === useIdx ? ' active' : '');
            var lbl = u.indexOf('multiembed') !== -1
              ? (u.indexOf('tmdb=1') !== -1 ? 'MultiEmbed TMDB' : 'MultiEmbed IMDb')
              : u.indexOf('vsembed') !== -1
              ? 'VidSrc'
              : u.indexOf('vidlink') !== -1
              ? 'VidLink HD'
              : '2Embed';
            btn.textContent = lbl;
            btn.onclick = function(e) {
              e.stopPropagation();
              loadFallbackIframe(i);
            };
            fbSwitcher.appendChild(btn);
          });
        }

        var ifr = document.createElement('iframe');
        ifr.id = 'fallback-embed-frame';
        ifr.src = url;
        ifr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:none;z-index:15;background:#000;';
        ifr.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
        ifr.allowFullscreen = true;

        // Detect "no sources" error in iframe content: auto-advance to next server in chain after 7s
        var noSourceTimer = setTimeout(function() {
          if (useIdx + 1 < fallbackChain.length) {
            statusText.textContent = 'Server ' + (useIdx + 1) + ' tidak tersedia, mencoba berikutnya...';
            loadFallbackIframe(useIdx + 1);
          }
        }, 7000);

        ifr.onload = function() {
          try {
            var ifrDoc = ifr.contentDocument || ifr.contentWindow.document;
            var bodyText = ifrDoc && ifrDoc.body ? ifrDoc.body.innerText : '';
            var hasError = /no sources|there are no|sorry.*no source/i.test(bodyText);
            if (hasError && useIdx + 1 < fallbackChain.length) {
              clearTimeout(noSourceTimer);
              statusText.textContent = 'Server ' + (useIdx + 1) + ' kosong, beralih ke server berikutnya...';
              setTimeout(function() { loadFallbackIframe(useIdx + 1); }, 600);
              return;
            }
            if (hasError && useIdx + 1 >= fallbackChain.length) {
              // All chain exhausted: signal parent React player to try next outer server
              clearTimeout(noSourceTimer);
              try { window.parent.postMessage({ type: 'IMOVIE_NO_SOURCE' }, '*'); } catch (e2) {}
              return;
            }
          } catch (e) {
            // Cross-origin: cannot read iframe DOM (expected for external embeds, ignore)
          }
          clearTimeout(noSourceTimer);
          statusText.textContent = ${JSON.stringify(title)} + ' · Server ' + (useIdx + 1);
        };

        ifr.onerror = function() {
          clearTimeout(noSourceTimer);
          if (useIdx + 1 < fallbackChain.length) {
            loadFallbackIframe(useIdx + 1);
          }
        };

        stage.appendChild(ifr);
        statusText.textContent = 'Menghubungkan · Server ' + (useIdx + 1) + '/' + fallbackChain.length + '...';
        enableDefaultTrack();
      }

      let startupTimer = null;
      let networkRetryCount = 0;

      function loadStream(idx, userTriggered) {
        if (!streams.length) {
          loadFallbackIframe(0);
          return;
        }
        currentIdx = idx;
        networkRetryCount = 0;
        renderButtons();
        spinner.classList.remove('hidden');

        if (startupTimer) {
          clearTimeout(startupTimer);
          startupTimer = null;
        }

        const targetUrl = streams[idx].proxyUrl;
        if (hls) {
          hls.destroy();
          hls = null;
        }

        if (window.Hls && Hls.isSupported()) {
          hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            startLevel: -1,
            abrEwmaDefaultEstimate: 2200000,
            abrBandWidthFactor: 0.9,
            abrBandWidthUpFactor: 0.7,
            maxBufferLength: 90,
            maxMaxBufferLength: 180,
            backBufferLength: 60,
            maxBufferSize: 120 * 1000 * 1000,
            maxBufferHole: 0.5,
            highBufferWatchdogPeriod: 2,
            nudgeOffset: 0.25,
            nudgeMaxRetry: 12,
            manifestLoadingTimeOut: 5500,
            manifestLoadingMaxRetry: 2,
            manifestLoadingRetryDelay: 350,
            levelLoadingTimeOut: 6000,
            levelLoadingMaxRetry: 3,
            fragLoadingTimeOut: 10000,
            fragLoadingMaxRetry: 6,
            fragLoadingRetryDelay: 400,
            startPosition: initialStartTime > 0 ? initialStartTime : -1
          });

          // Fast 5.5s Startup Watchdog: if this server is slow to respond, auto-switch to next mirror
          startupTimer = setTimeout(function() {
            if (video.readyState < 1 && idx + 1 < streams.length) {
              loadStream(idx + 1, userTriggered);
            }
          }, 5500);

          hls.loadSource(targetUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, function() {
            if (startupTimer) {
              clearTimeout(startupTimer);
              startupTimer = null;
            }
            spinner.classList.add('hidden');
            enableDefaultTrack();
            // Keep Adaptive Bitrate (ABR = -1) active so playback starts immediately and never buffers!
            hls.currentLevel = -1;
            if (initialStartTime > 0) {
              try { video.currentTime = initialStartTime; } catch (e) {}
            }
            video.play().then(function() {
              centerPlay.classList.add('hidden');
              backdrop.classList.add('hidden');
            }).catch(function() {
              // Browser blocked unmuted autoplay: start playing muted immediately so video never freezes at 0:00
              video.muted = true;
              video.play().then(function() {
                centerPlay.classList.add('hidden');
                backdrop.classList.add('hidden');
              }).catch(function() {
                centerPlay.classList.remove('hidden');
                if (initialStartTime > 0) {
                  backdrop.classList.add('hidden');
                } else {
                  backdrop.classList.remove('hidden');
                }
              });
            });
          });
          hls.on(Hls.Events.ERROR, function(_ev, data) {
            if (!data) return;
            // Handle non-fatal buffer stalls smoothly by nudging over tiny timestamp gaps
            if (!data.fatal && (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR || data.details === Hls.ErrorDetails.BUFFER_SEEK_OVER_HOLE)) {
              try {
                if (video.paused && !centerPlay.classList.contains('hidden')) return;
                hls.startLoad();
              } catch (e) {}
              return;
            }
            if (data.fatal) {
              if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                try {
                  hls.recoverMediaError();
                  return;
                } catch (e) {}
              }
              if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCount < 1) {
                networkRetryCount++;
                try {
                  hls.startLoad();
                  return;
                } catch (e) {}
              }
              if (startupTimer) {
                clearTimeout(startupTimer);
                startupTimer = null;
              }
              if (idx + 1 < streams.length) {
                loadStream(idx + 1, userTriggered);
              } else {
                loadFallbackIframe(0);
              }
            }
          });
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = targetUrl;
          video.addEventListener('loadedmetadata', function() {
            spinner.classList.add('hidden');
            enableDefaultTrack();
            if (initialStartTime > 0) {
              try { video.currentTime = initialStartTime; } catch (e) {}
            }
            video.play().catch(function() {});
          }, { once: true });
        }
      }

      // Auto-hide top bar after 3.5s of playback inactivity so video screen is 100% clean
      const topBar = document.getElementById('top-bar');
      let hideBarTimer = null;
      function wakeTopBar() {
        if (!topBar) return;
        topBar.style.opacity = '1';
        if (hideBarTimer) clearTimeout(hideBarTimer);
        if (!video.paused) {
          hideBarTimer = setTimeout(function() {
            if (!video.paused) topBar.style.opacity = '0';
          }, 3500);
        }
      }
      const gearBtn = document.getElementById('gear-btn');
      const fsBtn = document.getElementById('fs-btn');
      // Fullscreen the whole stage so the custom subtitle overlay stays visible.
      // iPhone Safari cannot fullscreen a div, so fall back to the native video player (native cues).
      if (fsBtn) {
        fsBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
          if (fsEl) {
            (document.exitFullscreen || document.webkitExitFullscreen).call(document);
            return;
          }
          var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
          if (req) {
            try {
              var pr = req.call(stage);
              if (pr && pr.catch) pr.catch(function() {});
            } catch (err) {}
          } else if (video.webkitEnterFullscreen) {
            syncNativeTracks();
            try { video.webkitEnterFullscreen(); } catch (err) {}
          }
        });
      }
      const settingsPanel = document.getElementById('settings-panel');
      gearBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        settingsPanel.style.display = settingsPanel.style.display === 'flex' ? 'none' : 'flex';
      });
      stage.addEventListener('click', function(e) {
        if (!settingsPanel.contains(e.target)) settingsPanel.style.display = 'none';
      });
      stage.addEventListener('mousemove', wakeTopBar, { passive: true });
      stage.addEventListener('touchstart', wakeTopBar, { passive: true });
      stage.addEventListener('click', wakeTopBar, { passive: true });

      // Anti-Buffer Quality Mode Selector (Auto ABR vs 720p Cepat vs 1080p Max)
      let currentQualityMode = 'auto';
      const qModeBtns = document.querySelectorAll('[data-qmode]');
      function applyQualityModeToHls() {
        if (!hls || !hls.levels || !hls.levels.length) return;
        if (currentQualityMode === 'auto') {
          hls.currentLevel = -1;
          hls.autoLevelCapping = -1;
        } else if (currentQualityMode === '720') {
          hls.currentLevel = -1;
          // Find level <= 720p or mid level
          let bestIdx = 0;
          for (let i = 0; i < hls.levels.length; i++) {
            if ((hls.levels[i].height || 0) <= 720) bestIdx = i;
          }
          hls.autoLevelCapping = bestIdx;
        } else if (currentQualityMode === 'max') {
          hls.autoLevelCapping = -1;
          hls.currentLevel = hls.levels.length - 1;
        }
      }
      qModeBtns.forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          currentQualityMode = btn.getAttribute('data-qmode') || 'auto';
          qModeBtns.forEach(function(b) {
            if (b.getAttribute('data-qmode') === currentQualityMode) b.classList.add('active');
            else b.classList.remove('active');
          });
          applyQualityModeToHls();
        });
      });

      video.addEventListener('loadedmetadata', function() {
        const mins = Math.floor((video.duration || 0) / 60);
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        const durStr = mins > 0 ? ' · ' + h + 'h ' + m + 'm Full Movie' : '';
        statusText.textContent = ${JSON.stringify(title)} + durStr;
        enableDefaultTrack();
      });

      centerPlay.addEventListener('click', function() {
        centerPlay.classList.add('hidden');
        backdrop.classList.add('hidden');
        video.muted = false;
        video.play().catch(function() {
          video.muted = true;
          video.play().catch(function(){});
        });
      });

      video.addEventListener('play', function() {
        centerPlay.classList.add('hidden');
        enableDefaultTrack();
        wakeTopBar();
        try { window.parent.postMessage({ type: 'PLAYER_EVENT', data: { event: 'play', currentTime: video.currentTime, duration: video.duration || 0 } }, '*'); } catch (e) {}
      });

      video.addEventListener('timeupdate', function() {
        if (video.currentTime > 0.2) {
          backdrop.classList.add('hidden');
          spinner.classList.add('hidden');
          centerPlay.classList.add('hidden');
        }
        updateActiveCueText();
        try { window.parent.postMessage({ type: 'PLAYER_EVENT', data: { event: 'timeupdate', currentTime: video.currentTime, duration: video.duration || 0 } }, '*'); } catch (e) {}
      });

      video.addEventListener('pause', function() {
        if (topBar) topBar.style.opacity = '1';
        if (!video.seeking) {
          centerPlay.classList.remove('hidden');
        }
        try { window.parent.postMessage({ type: 'PLAYER_EVENT', data: { event: 'pause', currentTime: video.currentTime, duration: video.duration || 0 } }, '*'); } catch (e) {}
      });

      video.addEventListener('waiting', function() {
        spinner.classList.remove('hidden');
      });

      video.addEventListener('playing', function() {
        spinner.classList.add('hidden');
        centerPlay.classList.add('hidden');
      });

      loadStream(currentIdx, false);
    })();
  </script>
</body>
</html>`;

    return new NextResponse(cleanPageHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  } catch (err: any) {
    return new NextResponse(`Error loading clean player: ${err?.message || String(err)}`, {
      status: 500
    });
  }
}
