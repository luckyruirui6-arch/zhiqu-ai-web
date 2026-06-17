/**
 * 智曲AI Web v2 — 主应用入口 (SPA Controller)
 *
 * Hash-based SPA 路由, 页面生命周期管理, 全局组件编排
 * 依赖: store.js (状态管理), audio.js (音频播放), api.js (API 请求层)
 */

// ============================================================
//  页面模块导入 — 动态导入 + 缓存, 避免初始 bundle 过大
// ============================================================
import { getState, setState, subscribe, savePlayState, loadPlayState, resolveCoverColors } from './store.js'
import { AudioPlayer } from './audio.js'

// 页面模块懒加载缓存
const _pageCache = {}

const PAGE_MODULES = {
  home: () => import('./pages/home.js'),
  create: () => import('./pages/create.js'),
  play: () => import('./pages/play.js'),
  library: () => import('./pages/library.js'),
  profile: () => import('./pages/profile.js'),
  settings: () => import('./pages/settings.js')
}

// ============================================================
//  路由映射
// ============================================================
const ROUTE_META = {
  home: { path: '#/home', label: '灵感', icon: 'musicNote' },
  create: { path: '#/create', label: '创作', icon: 'plusCircle' },
  library: { path: '#/library', label: '手稿', icon: 'bookmark' },
  profile: { path: '#/profile', label: '我', icon: 'user' },
  settings: { path: '#/settings', label: '设置', icon: 'gear' },
  play: { path: '#/play', label: '播放', icon: null }
}

const DEFAULT_ROUTE = 'home'

// ============================================================
//  SVG 图标库 — 全 inline SVG, 无 emoji
//  导航图标: stroke, 播放按钮: fill, 品牌 logo: fill
// ============================================================
const Icons = {
  // --- 导航图标 (stroke, viewBox 0 0 24 24) ---
  musicNote: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="8" cy="18" r="3"/>
    <path d="M11 18V6l10-3v11"/>
    <circle cx="18" cy="16" r="3"/>
    <line x1="11" y1="6" x2="21" y2="3"/>
  </svg>`,

  plusCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9"/>
    <line x1="12" y1="7" x2="12" y2="17"/>
    <line x1="7" y1="12" x2="17" y2="12"/>
  </svg>`,

  bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 19.5V4a2 2 0 012-2h12a2 2 0 012 2v15.5l-6-3.5-6 3.5z"/>
    <polyline points="4 19.5 4 7"/>
    <line x1="7" y1="5" x2="17" y2="5"/>
    <line x1="7" y1="9" x2="15" y2="9"/>
  </svg>`,

  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="8" r="4"/>
    <path d="M4 21c0-5 3.582-8 8-8s8 3 8 8"/>
  </svg>`,

  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="2.5"/>
    <path d="M19.24 13.12a7.56 7.56 0 00.36-2.24 7.56 7.56 0 00-.36-2.24l2.12-1.4a.8.8 0 00.2-1l-2-3.46a.8.8 0 00-1-.3l-2.48 1a7.32 7.32 0 00-3.88-2.24V.46a.8.8 0 00-.8-.8h-4a.8.8 0 00-.8.8v2.06a7.32 7.32 0 00-3.88 2.24l-2.48-1a.8.8 0 00-1 .3l-2 3.46a.8.8 0 00.2 1l2.12 1.4a7.56 7.56 0 00-.36 2.24 7.56 7.56 0 00.36 2.24l-2.12 1.4a.8.8 0 00-.2 1l2 3.46a.8.8 0 001 .3l2.48-1a7.32 7.32 0 003.88 2.24v2.06a.8.8 0 00.8.8h4a.8.8 0 00.8-.8v-2.06a7.32 7.32 0 003.88-2.24l2.48 1a.8.8 0 001-.3l2-3.46a.8.8 0 00-.2-1l-2.12-1.4z"/>
  </svg>`,

  // --- 播放控制图标 (fill) ---
  play: `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 4.5v15l12-7.5L7 4.5z"/>
  </svg>`,

  pause: `<svg viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="4" width="4" height="16" rx="1"/>
    <rect x="14" y="4" width="4" height="16" rx="1"/>
  </svg>`,

  // --- 导航图标 (stroke) ---
  skipForward: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="5 4 15 12 5 20"/>
    <line x1="19" y1="4" x2="19" y2="20"/>
  </svg>`,

  skipBackward: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="19 4 9 12 19 20"/>
    <line x1="5" y1="4" x2="5" y2="20"/>
  </svg>`,

  shuffle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="16 3 21 3 21 8"/>
    <line x1="4" y1="20" x2="21" y2="3"/>
    <polyline points="21 16 21 21 16 21"/>
    <line x1="15" y1="15" x2="21" y2="21"/>
    <line x1="4" y1="4" x2="9" y2="9"/>
  </svg>`,

  loop: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="1 4 1 10 7 10"/>
    <path d="M5.64 14.36A9 9 0 011 4"/>
    <polyline points="23 20 23 14 17 14"/>
    <path d="M18.36 9.64A9 9 0 0123 20"/>
  </svg>`,

  volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/>
    <path d="M15.54 8.46a5 5 0 010 7.07"/>
    <path d="M19.07 4.93a10 10 0 010 14.14"/>
  </svg>`,

  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/>
    <line x1="6" y1="6" x2="18" y2="18"/>
  </svg>`,

  chevronRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="9 18 15 12 9 6"/>
  </svg>`,

  // --- 品牌 Logo (filled, 用在 sidebar-brand) ---
  musicNoteFilled: `<svg viewBox="0 0 24 24" fill="currentColor">
    <circle cx="7" cy="18" r="4"/>
    <path d="M11 18V5l10-3v12"/>
    <circle cx="17" cy="15" r="4"/>
  </svg>`,

  // --- 迷你播放器 / 封面占位 ---
  headphones: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 14v-2a9 9 0 0118 0v2"/>
    <path d="M3 20a2 2 0 002 2h1a2 2 0 002-2v-2a2 2 0 00-2-2H5a2 2 0 00-2 2z"/>
    <path d="M17 20a2 2 0 002 2h1a2 2 0 002-2v-2a2 2 0 00-2-2h-1a2 2 0 00-2 2z"/>
  </svg>`,

  // --- Toast 图标 ---
  checkCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9"/>
    <polyline points="8 12 11 15 16 9"/>
  </svg>`,

  alertTriangle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>`,

  xCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9"/>
    <line x1="15" y1="9" x2="9" y2="15"/>
    <line x1="9" y1="9" x2="15" y2="15"/>
  </svg>`,

  infoCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9"/>
    <line x1="12" y1="16" x2="12" y2="12"/>
    <line x1="12" y1="8" x2="12.01" y2="8"/>
  </svg>`,

  // --- 创作页面用 ---
  sparkles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z"/>
    <path d="M4 17l.75 2.25L7 20l-2.25.75L4 23l-.75-2.25L1 20l2.25-.75z"/>
    <path d="M19 17l.5 1.5L21 19l-1.5.5-.5 1.5-.5-1.5L17 19l1.5-.5z"/>
  </svg>`
}

// ============================================================
//  Toast 类型 → 图标 & CSS 类
// ============================================================
const TOAST_CONFIG = {
  success: { icon: 'checkCircle', cssClass: 'toast-success' },
  error: { icon: 'xCircle', cssClass: 'toast-error' },
  warning: { icon: 'alertTriangle', cssClass: 'toast-warning' },
  info: { icon: 'infoCircle', cssClass: 'toast-info' }
}

// ============================================================
//  App 主类
// ============================================================
export class App {

  constructor() {
    // --- 核心服务 ---
    this.audioPlayer = new AudioPlayer()

    // --- 当前页面状态 ---
    this._currentRoute = DEFAULT_ROUTE
    this._currentPageModule = null
    this._isPageLoading = false

    // --- DOM 引用 (延迟获取) ---
    this._rootEl = null
    this._sidebarEl = null
    this._mainEl = null
    this._contentEl = null
    this._miniPlayerEl = null
    this._toastContainerEl = null
    this._modalOverlayEl = null

    // --- 迷你播放器节流 ---
    this._lastMiniPlayerUpdate = 0
    this._MINI_PLAYER_THROTTLE_MS = 250 // 4fps

    // --- 状态订阅 ---
    this._unsubscribers = []

    // --- 事件处理器引用 (用于解绑) ---
    this._onHashChange = this._handleHashChange.bind(this)
    this._onKeyDown = this._handleKeyDown.bind(this)
    this._onMiniPlayerClick = this._handleMiniPlayerClick.bind(this)
    this._onModalOverlayClick = this._handleModalOverlayClick.bind(this)
  }

  // ============================================================
  //  初始化
  // ============================================================
  async init() {
    const state = getState()

    // 1. 渲染 app shell
    this._renderShell()

    // 2. 缓存 DOM 引用
    this._cacheDOMElements()

    // 3. 设置商店 → 音频播放列表
    this.audioPlayer.setPlaylist(state.songs)
    this._applyAudioSettings(state.settings)

    // 3.5 恢复上次播放状态（刷新后不丢失）
    const playState = loadPlayState()
    if (playState && playState.songId) {
      const song = state.songs.find(s => s.id === playState.songId)
      if (song && song.audioUrl) {
        setState('currentSong', song)
        // 不自动播放，只恢复到暂停状态（浏览器策略禁止自动播放）
      }
    }

    // 4. 注册全局事件
    this.setupGlobalListeners()

    // 5. 订阅状态变化
    this._unsubscribers.push(
      subscribe((path, newState) => this._onStateChange(path, newState))
    )

    // 6. 订阅音频播放器事件
    this._bindAudioEvents()

    // 7. 初始化路由
    this._handleHashChange()

    // 8. 设置当前路由到状态
    setState('currentRoute', this._currentRoute)

    // 9. 🚀 启动完成 — 控制台欢迎信息
    console.log('%c🎵 智曲AI %cv2.0 %c已就绪',
      'font-size:20px;font-weight:700;color:#FF5E3A;',
      'font-size:14px;color:#8C8278;',
      '')
    console.log('%c  Hash SPA · AudioPlayer · Store · DeepSeek + MiniMax',
      'color:#B8AFA5;font-size:12px;')
  }

  // ============================================================
  //  路由
  // ============================================================
  navigate(route) {
    if (!ROUTE_META[route] && route !== 'play') {
      // 对于 play 路由，ROUTE_META 中有定义但不显示在导航栏
    }
    window.location.hash = ROUTE_META[route]?.path || `#/${route}`
  }

  getCurrentRoute() {
    return this._currentRoute
  }

  _handleHashChange() {
    const hash = window.location.hash || '#/home'
    // 从 #/xxx 提取路由名
    let route = hash.replace('#/', '')
    if (!route || !ROUTE_META[route]) {
      route = DEFAULT_ROUTE
    }
    this._loadPage(route)
  }

  async _loadPage(route) {
    if (this._isPageLoading) return
    this._isPageLoading = true

    const prevRoute = this._currentRoute

    // 1. 卸载旧页面
    if (this._currentPageModule && typeof this._currentPageModule.unmount === 'function') {
      try {
        this._currentPageModule.unmount()
      } catch (e) {
        console.warn('[App] 卸载页面异常:', e)
      }
    }

    // 2. 加载新页面模块 (带缓存)
    let mod
    try {
      if (_pageCache[route]) {
        mod = _pageCache[route]
      } else {
        const loader = PAGE_MODULES[route]
        if (!loader) {
          console.error(`[App] 未知路由: ${route}`)
          this._isPageLoading = false
          return
        }
        const loaded = await loader()
        mod = loaded
        _pageCache[route] = mod
      }
    } catch (e) {
      console.error(`[App] 加载页面模块失败 (${route}):`, e)
      this._isPageLoading = false
      return
    }

    // 3. 渲染新页面
    this._currentRoute = route
    this._currentPageModule = mod
    setState('currentRoute', route)

    // 4. 更新侧边栏高亮
    this._updateSidebarActive()

    // 5. 渲染页面内容 (带动画)
    await this._renderPageWithTransition(route, mod)

    this._isPageLoading = false
  }

  async _renderPageWithTransition(route, mod) {
    if (!this._contentEl) return

    const state = getState()

    // 页面淡出
    this._contentEl.style.opacity = '0'
    this._contentEl.style.transition = 'opacity 0.15s ease-out'

    await new Promise(r => setTimeout(r, 150))

    // 渲染新内容
    let html = ''
    if (typeof mod.render === 'function') {
      try {
        html = mod.render(state)
      } catch (e) {
        console.error(`[App] 渲染页面失败 (${route}):`, e)
        html = this._renderErrorState('页面渲染失败')
      }
    } else {
      html = this._renderErrorState('页面模块未正确导出 render()')
    }

    this._contentEl.innerHTML = html

    // 页面淡入
    this._contentEl.style.opacity = '1'
    this._contentEl.style.transition = 'opacity 0.2s ease-in'

    // 挂载页面事件
    if (typeof mod.mount === 'function') {
      try {
        mod.mount(this._contentEl, state, this)
      } catch (e) {
        console.error(`[App] 挂载页面失败 (${route}):`, e)
      }
    }

    // 滚动到顶部
    this._mainEl?.scrollTo({ top: 0, behavior: 'smooth' })

    // 如果是播放页面, 可能需要 right panel 的特殊处理
  }

  // ============================================================
  //  App Shell 渲染
  // ============================================================
  _renderShell() {
    const html = `
    <div class="app-shell" id="app-root">
      ${this._renderSidebarHTML()}
      <main class="app-main" id="app-main">
        <div class="app-content" id="app-content"></div>
      </main>
      ${this._renderMiniPlayerHTML()}
      <div class="toast-container" id="toast-container"></div>
      ${this._renderModalOverlayHTML()}
      <nav class="mobile-tab-bar" id="mobile-tab-bar">
        ${this._renderMobileTabBarHTML()}
      </nav>
    </div>`

    const appEl = document.getElementById('app')
    if (appEl) {
      appEl.innerHTML = html
    } else {
      document.body.insertAdjacentHTML('beforeend', html)
    }
  }

  // ============================================================
  //  Sidebar
  // ============================================================
  _renderSidebarHTML() {
    const items = ['home', 'create', 'library', 'profile']
    const navItemsHTML = items.map(route => {
      const meta = ROUTE_META[route]
      const isActive = this._currentRoute === route
      return `
      <a class="nav-item${isActive ? ' active' : ''}" 
         data-route="${route}" 
         href="#/${route}"
         aria-current="${isActive ? 'page' : 'false'}">
        <span class="nav-icon">${Icons[meta.icon]}</span>
        <span class="nav-label">${meta.label}</span>
      </a>`
    }).join('')

    return `
    <aside class="app-sidebar" id="app-sidebar">
      <div class="sidebar-brand">
        <div class="sidebar-logo">
          ${Icons.musicNoteFilled}
        </div>
        <span class="sidebar-brand-text">智曲AI</span>
      </div>
      <nav class="sidebar-nav" id="sidebar-nav">
        ${navItemsHTML}
      </nav>
      <div class="sidebar-footer">
        <a class="nav-item" data-route="settings" href="#/settings">
          <span class="nav-icon">${Icons.gear}</span>
          <span class="nav-label">设置</span>
        </a>
      </div>
    </aside>`
  }

  _updateSidebarActive() {
    const navItems = this._sidebarEl?.querySelectorAll('.nav-item')
    if (!navItems) return

    navItems.forEach(item => {
      const route = item.getAttribute('data-route')
      if (route === this._currentRoute || 
          (this._currentRoute === 'play' && route === 'library')) {
        item.classList.add('active')
      } else {
        item.classList.remove('active')
      }
    })

    // 同时更新移动端底部导航
    const tabItems = document.querySelectorAll('.tab-bar-item')
    tabItems.forEach(item => {
      const route = item.getAttribute('data-route')
      if (route === this._currentRoute || 
          (this._currentRoute === 'play' && route === 'library')) {
        item.classList.add('active')
      } else {
        item.classList.remove('active')
      }
    })
  }

  // --- 移动端底部 Tab Bar ---
  _renderMobileTabBarHTML() {
    const tabs = [
      { route: 'home', icon: 'musicNote', label: '灵感' },
      { route: 'create', icon: 'plusCircle', label: '创作' },
      { route: 'library', icon: 'bookmark', label: '手稿' },
      { route: 'profile', icon: 'user', label: '我' }
    ]

    return `
    <div class="tab-bar-inner">
      ${tabs.map(t => {
        const isActive = this._currentRoute === t.route
        return `
        <a class="tab-bar-item${isActive ? ' active' : ''}" 
           data-route="${t.route}" 
           href="#/${t.route}">
          <span class="tab-bar-icon">${Icons[t.icon]}</span>
          <span>${t.label}</span>
        </a>`
      }).join('')}
    </div>`
  }

  // ============================================================
  //  Mini Player
  // ============================================================
  _renderMiniPlayerHTML() {
    return `
    <div class="mini-player" id="mini-player" style="display:none;">
      <div class="mini-player-progress" id="mini-player-progress-track">
        <div class="mini-player-progress-fill" id="mini-player-progress-fill" style="width:0%;"></div>
      </div>
      <div class="mini-player-inner">
        <div class="mini-player-cover" id="mini-player-cover">
          ${Icons.headphones}
        </div>
        <div class="mini-player-info">
          <div class="mini-player-title" id="mini-player-title">未选择歌曲</div>
          <div class="mini-player-artist" id="mini-player-artist"></div>
        </div>
        <div class="mini-player-controls">
          <button class="mini-player-btn" id="mini-player-prev" title="上一首">
            ${Icons.skipBackward}
          </button>
          <button class="mini-player-btn play" id="mini-player-play" title="播放/暂停">
            ${Icons.play}
          </button>
          <button class="mini-player-btn" id="mini-player-next" title="下一首">
            ${Icons.skipForward}
          </button>
        </div>
      </div>
    </div>`
  }

  /**
   * 更新迷你播放器 UI (节流 4fps)
   */
  _updateMiniPlayer(data) {
    const now = performance.now()
    if (now - this._lastMiniPlayerUpdate < this._MINI_PLAYER_THROTTLE_MS) return
    this._lastMiniPlayerUpdate = now

    const state = data || getState()
    const song = state.currentSong

    const playerEl = this._miniPlayerEl
    if (!playerEl) return

    // 显示/隐藏
    if (song && song.audioUrl) {
      playerEl.style.display = 'block'
    } else {
      playerEl.style.display = 'none'
      return
    }

    // 歌曲信息
    const titleEl = document.getElementById('mini-player-title')
    const artistEl = document.getElementById('mini-player-artist')
    const coverEl = document.getElementById('mini-player-cover')

    if (titleEl) titleEl.textContent = song.title || '未知歌曲'
    if (artistEl) {
      const genreName = (song.genre && typeof song.genre === 'object' && song.genre.name) 
        ? song.genre.name 
        : (song.genreName || song.genre || '')
      artistEl.textContent = genreName || '智曲AI'
    }

    // 封面
    if (coverEl) {
      const colors = resolveCoverColors(song.coverGradient, song.coverGradientEnd)
      coverEl.setAttribute('style', `background:linear-gradient(135deg,${colors.start},${colors.end});`)
      if (song.coverImage) {
        coverEl.innerHTML = `<img src="${this._escapeHTML(song.coverImage)}" alt="${this._escapeHTML(song.title || '')}">`
      } else {
        coverEl.innerHTML = Icons.headphones
      }
    }

    // 播放/暂停按钮
    const playBtn = document.getElementById('mini-player-play')
    if (playBtn) {
      playBtn.innerHTML = state.isPlaying ? Icons.pause : Icons.play
    }

    // 进度条
    const progressFill = document.getElementById('mini-player-progress-fill')
    if (progressFill) {
      const pct = this.audioPlayer.progressPercent
      progressFill.style.width = pct + '%'
    }

    // 事件委托：点击迷你播放器跳转到播放页
    // (只绑定一次，已在 init 中处理)
  }

  _handleMiniPlayerClick(e) {
    // 如果点击的是控制按钮，不跳转
    if (e.target.closest('.mini-player-btn')) return
    // 如果点击的是进度条，处理 seek
    if (e.target.closest('#mini-player-progress-track')) {
      const track = document.getElementById('mini-player-progress-track')
      const rect = track.getBoundingClientRect()
      const ratio = (e.clientX - rect.left) / rect.width
      if (this.audioPlayer.duration) {
        this.audioPlayer.seekTo(ratio * this.audioPlayer.duration)
      }
      return
    }
    // 点击其他区域：展开到播放页
    this.navigate('play')
  }

  // ============================================================
  //  全局事件处理
  // ============================================================
  setupGlobalListeners() {
    // Hash 路由变化
    window.addEventListener('hashchange', this._onHashChange)

    // 键盘快捷键
    document.addEventListener('keydown', this._onKeyDown)

    // 迷你播放器事件委托
    if (this._miniPlayerEl) {
      this._miniPlayerEl.addEventListener('click', this._onMiniPlayerClick)

      // 播放/暂停按钮
      const playBtn = document.getElementById('mini-player-play')
      if (playBtn) {
        playBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          this._togglePlay()
        })
      }

      // 上一首/下一首按钮
      const prevBtn = document.getElementById('mini-player-prev')
      if (prevBtn) {
        prevBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          this.audioPlayer.skipPrev()
        })
      }
      const nextBtn = document.getElementById('mini-player-next')
      if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          this.audioPlayer.skipNext()
        })
      }
    }

    // 侧边栏点击事件委托 — 防止页面重新加载
    if (this._sidebarEl) {
      this._sidebarEl.addEventListener('click', (e) => {
        const navItem = e.target.closest('.nav-item')
        if (!navItem) return

        // 只处理有 data-route 的链接
        const route = navItem.getAttribute('data-route')
        if (!route) return

        e.preventDefault()
        this.navigate(route)
      })
    }

    // 移动端 tab bar 点击
    const mobileBar = document.getElementById('mobile-tab-bar')
    if (mobileBar) {
      mobileBar.addEventListener('click', (e) => {
        const tabItem = e.target.closest('.tab-bar-item')
        if (!tabItem) return
        const route = tabItem.getAttribute('data-route')
        if (!route) return
        e.preventDefault()
        this.navigate(route)
      })
    }

    // 模态框遮罩点击关闭
    if (this._modalOverlayEl) {
      this._modalOverlayEl.addEventListener('click', this._onModalOverlayClick)
    }

    // 主内容区域事件委托 (页面内事件)
    if (this._contentEl) {
      this._contentEl.addEventListener('click', (e) => {
        // 处理全局按钮事件委托
        const linkEl = e.target.closest('[data-navigate]')
        if (linkEl) {
          const target = linkEl.getAttribute('data-navigate')
          if (target) {
            e.preventDefault()
            this.navigate(target)
          }
        }

        // 处理全局 action 按钮
        const actionEl = e.target.closest('[data-action]')
        if (actionEl) {
          const action = actionEl.getAttribute('data-action')
          this._handleGlobalAction(action, actionEl, e)
        }
      })
    }

    // 窗口大小调整 — 为页面模块提供响应式信号
    let resizeTimer
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        setState('windowWidth', window.innerWidth)
      }, 200)
    })
  }

  _handleHashChange() {
    this._loadPage(this._getRouteFromHash())
  }

  _getRouteFromHash() {
    const hash = window.location.hash || '#/home'
    let route = hash.replace('#/', '')
    if (!route || !ROUTE_META[route]) {
      route = DEFAULT_ROUTE
    }
    return route
  }

  _hashToRoute(hash) {
    return hash.replace('#/', '')
  }

  _handleKeyDown(e) {
    // 忽略输入框中的按键
    if (e.target.tagName === 'INPUT' || 
        e.target.tagName === 'TEXTAREA' || 
        e.target.isContentEditable) {
      return
    }

    const state = getState()
    if (!state.currentSong || !state.currentSong.audioUrl) return

    switch (e.code) {
      case 'Space':
        e.preventDefault()
        this._togglePlay()
        break

      case 'ArrowLeft':
        e.preventDefault()
        this.audioPlayer.seekTo(Math.max(0, this.audioPlayer.currentTime - 5))
        break

      case 'ArrowRight':
        e.preventDefault()
        this.audioPlayer.seekTo(Math.min(
          this.audioPlayer.duration || 0, 
          this.audioPlayer.currentTime + 5
        ))
        break

      case 'ArrowUp':
        e.preventDefault()
        this._adjustVolume(0.1)
        break

      case 'ArrowDown':
        e.preventDefault()
        this._adjustVolume(-0.1)
        break

      default:
        break
    }
  }

  _togglePlay() {
    const state = getState()
    if (state.isPlaying) {
      this.audioPlayer.pause()
    } else {
      this.audioPlayer.resume()
    }
  }

  _adjustVolume(delta) {
    const state = getState()
    const newVol = Math.max(0, Math.min(100, (state.settings.volume || 80) + delta * 100))
    setState('settings.volume', newVol)

    // 也需要通知 AudioPlayer
    this.audioPlayer.setVolume(newVol / 100)
  }

  _handleGlobalAction(action, element, event) {
    switch (action) {
      case 'toggle-play':
        this._togglePlay()
        break
      case 'skip-next':
        this.audioPlayer.skipNext()
        break
      case 'skip-prev':
        this.audioPlayer.skipPrev()
        break
      case 'toggle-shuffle': {
        const currentShuffle = this.audioPlayer.getShuffle()
        this.audioPlayer.setShuffle(!currentShuffle)
        setState('settings.shuffle', !currentShuffle)
        break
      }
      case 'toggle-loop': {
        const modes = ['list', 'single', 'order']
        const currentMode = this.audioPlayer.getLoopMode()
        const nextIdx = (modes.indexOf(currentMode) + 1) % modes.length
        this.audioPlayer.setLoopMode(modes[nextIdx])
        setState('settings.loopMode', modes[nextIdx])
        break
      }
      default:
        break
    }
  }

  // ============================================================
  //  Toast 通知
  // ============================================================
  showToast(message, type = 'info') {
    const container = this._toastContainerEl
    if (!container) return

    const config = TOAST_CONFIG[type] || TOAST_CONFIG.info
    const id = 'toast-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)

    const toastHTML = `
    <div class="toast ${config.cssClass}" id="${id}">
      <span class="toast-icon">${Icons[config.icon]}</span>
      <div class="toast-content">
        <div class="toast-message">${this._escapeHTML(message)}</div>
      </div>
    </div>`

    container.insertAdjacentHTML('beforeend', toastHTML)

    const toastEl = document.getElementById(id)
    if (!toastEl) return

    // 退出动画
    const remove = () => {
      toastEl.classList.add('toast-exit')
      toastEl.addEventListener('animationend', () => {
        if (toastEl.parentNode) {
          toastEl.parentNode.removeChild(toastEl)
        }
      }, { once: true })
    }

    // 自动关闭
    const timeoutId = setTimeout(remove, 3000)

    // 点击可提前关闭
    toastEl.addEventListener('click', () => {
      clearTimeout(timeoutId)
      remove()
    })

    // 最多保留 5 个 toast
    const toasts = container.querySelectorAll('.toast')
    if (toasts.length > 5) {
      const oldest = toasts[0]
      oldest.classList.add('toast-exit')
      oldest.addEventListener('animationend', () => {
        if (oldest.parentNode) oldest.parentNode.removeChild(oldest)
      }, { once: true })
    }
  }

  // ============================================================
  //  Modal 对话框
  // ============================================================
  showModal(options = {}) {
    const {
      title = '',
      content = '',
      footer = '',
      size = '',     // 'sm' | 'lg' | ''
      onClose = null
    } = options

    // 关闭已存在的 modal
    this.closeModal()

    const overlay = this._modalOverlayEl
    if (!overlay) return

    const sizeClass = size ? `modal-${size}` : ''

    overlay.innerHTML = `
    <div class="modal ${sizeClass}">
      <div class="modal-header">
        <h2 class="modal-title">${this._escapeHTML(title)}</h2>
        <button class="modal-close" id="modal-close-btn">
          ${Icons.close}
        </button>
      </div>
      <div class="modal-body">
        ${content}
      </div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>`

    overlay.style.display = 'flex'

    // 关闭按钮
    const closeBtn = document.getElementById('modal-close-btn')
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.closeModal(onClose))
    }

    // ESC 关闭
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        this.closeModal(onClose)
        document.removeEventListener('keydown', escHandler)
      }
    }
    document.addEventListener('keydown', escHandler)

    // 保存清理引用
    this._modalEscHandler = escHandler
    this._modalOnClose = onClose
  }

  closeModal(onClose) {
    const cb = onClose || this._modalOnClose
    if (typeof cb === 'function') {
      try { cb() } catch {}
    }

    const overlay = this._modalOverlayEl
    if (!overlay) return

    overlay.style.display = 'none'
    overlay.innerHTML = ''

    if (this._modalEscHandler) {
      document.removeEventListener('keydown', this._modalEscHandler)
      this._modalEscHandler = null
    }
    this._modalOnClose = null
  }

  _handleModalOverlayClick(e) {
    if (e.target === e.currentTarget) {
      // 点击遮罩背景 — 关闭
    }
    // 实际上，modal 内部点击不应关闭，让 modal-close 按钮处理
  }

  // ============================================================
  //  DOM 引用缓存
  // ============================================================
  _cacheDOMElements() {
    this._rootEl = document.getElementById('app-root')
    this._sidebarEl = document.getElementById('app-sidebar')
    this._mainEl = document.getElementById('app-main')
    this._contentEl = document.getElementById('app-content')
    this._miniPlayerEl = document.getElementById('mini-player')
    this._toastContainerEl = document.getElementById('toast-container')
    this._modalOverlayEl = document.getElementById('modal-overlay')
  }

  // ============================================================
  //  状态变更响应
  // ============================================================
  _onStateChange(path, state) {
    // 更新迷你播放器
    if (path === 'currentSong' || path === 'isPlaying' || path === 'currentTime') {
      this._updateMiniPlayer(state)
    }

    // 播放列表更新
    if (path === 'songs') {
      this.audioPlayer.setPlaylist(state.songs)
    }

    // 设置更新
    if (path.startsWith('settings')) {
      this._applyAudioSettings(state.settings)
    }

    // 当前歌曲变化 — 持久化播放状态
    if (path === 'currentSong') {
      this._updateMiniPlayer(state)
      savePlayState(state.currentSong?.id || null)
    }
  }

  _applyAudioSettings(settings) {
    if (!settings) return
    if (settings.volume !== undefined) {
      this.audioPlayer.setVolume(settings.volume / 100)
    }
    if (settings.loopMode) {
      this.audioPlayer.setLoopMode(settings.loopMode)
    }
  }

  // ============================================================
  //  音频事件绑定
  // ============================================================
  _bindAudioEvents() {
    this.audioPlayer.on('play', (detail) => {
      setState('isPlaying', true)
      const song = detail.song || this.audioPlayer.currentSong
      if (song) setState('currentSong', song)
    })

    this.audioPlayer.on('pause', () => {
      setState('isPlaying', false)
    })

    this.audioPlayer.on('stop', () => {
      setState('isPlaying', false)
    })

    this.audioPlayer.on('timeupdate', (detail) => {
      setState('currentTime', detail.currentTime || 0)
    })

    this.audioPlayer.on('songchange', (detail) => {
      if (detail.song) setState('currentSong', detail.song)
    })

    this.audioPlayer.on('ended', () => {
      setState('isPlaying', false)
    })

    this.audioPlayer.on('error', (detail) => {
      this.showToast(detail.message || '播放出错', 'error')
    })
  }

  // ============================================================
  //  内部辅助
  // ============================================================
  _renderErrorState(message) {
    return `
    <div class="empty-state">
      <div class="empty-state-icon">
        ${Icons.alertTriangle}
      </div>
      <h3 class="empty-state-title">出错了</h3>
      <p class="empty-state-desc">${this._escapeHTML(message)}</p>
    </div>`
  }

  _escapeHTML(str) {
    if (!str) return ''
    const div = document.createElement('div')
    div.textContent = str
    return div.innerHTML
  }

  // ============================================================
  //  渲染方法 (兼容旧 API)
  // ============================================================
  renderApp() {
    this._renderShell()
    this._cacheDOMElements()
  }

  renderPage() {
    const mod = this._currentPageModule
    if (!mod || !this._contentEl) return
    const state = getState()
    let html = ''
    if (typeof mod.render === 'function') {
      html = mod.render(state)
    }
    this._contentEl.innerHTML = html
    if (typeof mod.mount === 'function') {
      mod.mount(this._contentEl, state, this)
    }
  }

  renderSidebar() {
    if (this._sidebarEl) {
      this._sidebarEl.outerHTML = this._renderSidebarHTML()
      this._cacheDOMElements()
    }
  }

  renderMiniPlayer() {
    if (this._miniPlayerEl) {
      this._miniPlayerEl.outerHTML = this._renderMiniPlayerHTML()
      this._cacheDOMElements()
    }
  }

  // ============================================================
  //  销毁
  // ============================================================
  destroy() {
    // 解绑事件
    window.removeEventListener('hashchange', this._onHashChange)
    document.removeEventListener('keydown', this._onKeyDown)

    if (this._miniPlayerEl) {
      this._miniPlayerEl.removeEventListener('click', this._onMiniPlayerClick)
    }
    if (this._modalOverlayEl) {
      this._modalOverlayEl.removeEventListener('click', this._onModalOverlayClick)
    }

    // 取消状态订阅
    this._unsubscribers.forEach(unsub => {
      try { unsub() } catch {}
    })
    this._unsubscribers = []

    // 销毁音频播放器
    this.audioPlayer.destroy()

    // 卸载当前页面
    if (this._currentPageModule && typeof this._currentPageModule.unmount === 'function') {
      try {
        this._currentPageModule.unmount()
      } catch {}
    }

    // 清除 DOM
    const root = document.getElementById('app-root')
    if (root) root.remove()
  }
}

// ============================================================
//  模态框 HTML (独立于 app-shell, 确保 z-index 正确)
// ============================================================
function _renderModalOverlayHTML() {
  return `
  <div class="modal-overlay" id="modal-overlay" style="display:none;"></div>`
}

// 将 _renderModalOverlayHTML 设为静态方法在本文件内可用
App.prototype._renderModalOverlayHTML = _renderModalOverlayHTML

// ============================================================
//  导出的工具函数
// ============================================================

/**
 * 应用入口 — 在 HTML 中调用:
 *   import { bootstrap } from './js/app.js'
 *   bootstrap()
 */
export async function bootstrap() {
  const app = new App()
  await app.init()
  return app
}

/**
 * 图标渲染辅助 — 可用于页面模块中
 * @param {string} name - 图标名称
 * @returns {string} SVG HTML
 */
export function icon(name) {
  return Icons[name] || ''
}

/**
 * 路由元数据 — 页面模块可用
 */
export { ROUTE_META as routes }

// ============================================================
//  自动启动 — 当作为 <script type="module"> 引入时自动执行
// ============================================================
bootstrap().catch(err => {
  console.error('[智曲AI] 启动失败:', err)
})
