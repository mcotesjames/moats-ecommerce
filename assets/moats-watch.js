// Loads the YouTube player for a playlist when the section nears the viewport,
// fills the poster from the playlist's first video, and starts playback from our own buttons.

const API_SRC = 'https://www.youtube.com/iframe_api';
let apiPromise;

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => {
      apiPromise = undefined;
      reject(new Error('YouTube API failed to load'));
    };
    document.head.append(script);
  });
  return apiPromise;
}

function formatDuration(totalSeconds) {
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${Math.max(minutes, 1)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

class MoatsWatch extends HTMLElement {
  connectedCallback() {
    this.playlistId = this.dataset.playlist;
    if (!this.playlistId) return;

    this.frame = this.querySelector('[data-frame]');
    this.posterImage = this.querySelector('[data-poster-image]');
    this.titleEl = this.querySelector('[data-title]');
    this.durationEl = this.querySelector('[data-duration]');
    this.ready = false;
    this.wantsPlay = false;

    this.onPlayClick = this.onPlayClick.bind(this);
    this.querySelectorAll('[data-play]').forEach((el) => el.addEventListener('click', this.onPlayClick));

    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          this.observer.disconnect();
          this.init();
        }
      },
      { rootMargin: '800px 0px' }
    );
    this.observer.observe(this);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.player?.destroy?.();
  }

  async init() {
    if (this.initStarted) return;
    this.initStarted = true;
    try {
      const YT = await loadYouTubeApi();
      const mount = document.createElement('div');
      this.frame.append(mount);
      this.player = new YT.Player(mount, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars: {
          listType: 'playlist',
          list: this.playlistId,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => this.onReady(),
          onStateChange: (event) => this.onStateChange(event),
          onError: () => this.onError(),
        },
      });
    } catch {
      this.onError();
    }
  }

  onReady() {
    this.ready = true;
    const iframe = this.player.getIframe?.();
    if (iframe) {
      iframe.title = this.titleEl?.textContent.trim() || 'YouTube video player';
      iframe.tabIndex = -1;
    }
    this.fillPoster();
    if (this.wantsPlay) this.play();
  }

  fillPoster(attempt = 0) {
    const data = this.player.getVideoData?.() || {};
    const videoId = this.player.getPlaylist?.()?.[0] || data.video_id;
    const duration = this.player.getDuration?.() || 0;

    if (data.title && this.titleEl) {
      this.titleEl.textContent = data.title;
      const iframe = this.player.getIframe?.();
      if (iframe) iframe.title = data.title;
    }
    if (duration && this.durationEl) {
      this.durationEl.textContent = ` · ${formatDuration(duration)}`;
      this.durationEl.hidden = false;
    }
    if (videoId && this.posterImage && !this.posterVideoId) {
      this.posterVideoId = videoId;
      this.setThumbnail(videoId);
    }

    // Playlist metadata can arrive a moment after onReady; retry briefly for anything missing.
    if ((!data.title || !duration || !videoId) && attempt < 10) {
      setTimeout(() => this.fillPoster(attempt + 1), 400);
    }
  }

  setThumbnail(videoId) {
    const image = this.posterImage;
    const candidates = ['maxresdefault', 'sddefault', 'hqdefault'];
    const tryNext = (index) => {
      if (index >= candidates.length) return;
      const probe = new Image();
      probe.onload = () => {
        // YouTube serves a 120px grey placeholder when a size doesn't exist.
        if (probe.naturalWidth <= 120) return tryNext(index + 1);
        image.removeAttribute('srcset');
        image.removeAttribute('sizes');
        image.src = probe.src;
        image.hidden = false;
      };
      probe.onerror = () => tryNext(index + 1);
      probe.src = `https://i.ytimg.com/vi/${videoId}/${candidates[index]}.jpg`;
    };
    tryNext(0);
  }

  onPlayClick(event) {
    if (this.failed) return; // Let the Watch now link open YouTube.
    event.preventDefault();
    this.wantsPlay = true;
    this.classList.add('is-playing');
    if (this.ready) this.play();
    else this.init();
  }

  play() {
    this.wantsPlay = false;
    this.player.playVideo();
    const iframe = this.player.getIframe?.();
    if (iframe) {
      iframe.removeAttribute('tabindex');
      iframe.focus({ preventScroll: true });
    }
  }

  onStateChange(event) {
    if (event.data === window.YT?.PlayerState?.PLAYING) this.classList.add('is-playing');
  }

  onError() {
    this.failed = true;
    this.classList.remove('is-playing');
    this.classList.add('is-failed');
  }
}

if (!customElements.get('moats-watch')) customElements.define('moats-watch', MoatsWatch);
