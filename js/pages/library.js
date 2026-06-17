/**
 * 智曲AI Web — Library / 手稿页面
 *
 * 展示用户创作的所有歌曲：
 *   - Header: 标题 + 视图切换 (grid / list) + 搜索输入
 *   - 筛选行: 横向滚动的风格芯片 (全部 + GENRES)
 *   - 主体:
 *       网格视图 (默认): 3 列歌曲卡片, hover 出现播放按钮
 *       列表视图: 列表行, 缩略图 + 信息 + 播放/暂停 + 三点菜单
 *   - 空态: 引导用户去创作
 *
 * 交互:
 *   - 点击芯片 → 按风格过滤
 *   - 搜索输入 → 按标题/风格名模糊过滤
 *   - 视图切换 → 切换显示模式
 *   - 网格卡片点击 → 跳转到 #/play
 *   - 列表行播放 → 通过 app.player 播放/暂停
 *   - 列表行三点菜单 → 分享 / 下载 / 删除
 *   - 删除 → 二次确认弹窗 → removeSong
 */

import {
  getState,
  GENRES,
  resolveCoverColors,
  removeSong,
  formatDuration,
  subscribe
} from '../store.js'
import { icon as _appIcon } from '../app.js'

// ============================================================
//  本地图标补全 — app.js 中未提供的图标
//  viewBox 与全局 Icons 保持一致 (0 0 24 24)
// ============================================================

const _LocalIcons = {
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="11" cy="11" r="7"/>
    <line x1="21" y1="21" x2="16.5" y2="16.5"/>
  </svg>`,

  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3"  y="3"  width="7" height="7" rx="1.5"/>
    <rect x="14" y="3"  width="7" height="7" rx="1.5"/>
    <rect x="3"  y="14" width="7" height="7" rx="1.5"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
  </svg>`,

  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <line x1="4"  y1="6"  x2="20" y2="6"/>
    <line x1="4"  y1="12" x2="20" y2="12"/>
    <line x1="4"  y1="18" x2="20" y2="18"/>
  </svg>`,

  moreVertical: `<svg viewBox="0 0 24 24" fill="currentColor">
    <circle cx="12" cy="5"  r="1.6"/>
    <circle cx="12" cy="12" r="1.6"/>
    <circle cx="12" cy="19" r="1.6"/>
  </svg>`,

  share: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="18" cy="5" r="2.5"/>
    <circle cx="6"  cy="12" r="2.5"/>
    <circle cx="18" cy="19" r="2.5"/>
    <line x1="8.2"  y1="10.8" x2="15.8" y2="6.2"/>
    <line x1="8.2"  y1="13.2" x2="15.8" y2="17.8"/>
  </svg>`,

  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 4v11"/>
    <polyline points="7 10 12 15 17 10"/>
    <path d="M4 18v1.5A1.5 1.5 0 005.5 21h13a1.5 1.5 0 001.5-1.5V18"/>
  </svg>`,

  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="4 7 20 7"/>
    <path d="M9 7V4h6v3"/>
    <path d="M6 7l1 13a1.5 1.5 0 001.5 1.4h7a1.5 1.5 0 001.5-1.4l1-13"/>
    <line x1="10" y1="11" x2="10" y2="18"/>
    <line x1="14" y1="11" x2="14" y2="18"/>
  </svg>`
}

/**
 * 图标渲染 — 优先使用 app 全局图标, 缺失时回落本地补全
 */
function icon(name) {
  return _appIcon(name) || _LocalIcons[name] || ''
}

// ============================================================
//  内部状态 (用于 unmount 清理)
// ============================================================

let _container = null
let _state = null
let _app = null
let _unsubscribers = []

// 一次性事件处理器引用
let _rootClickHandler = null
let _rootInputHandler = null
let _rootKeydownHandler = null

// 视图/筛选/搜索状态 (本模块独立维护, 不写入全局 store)
let _currentView = 'grid'    // 'grid' | 'list'
let _activeGenreId = 0       // 0 = 全部
let _searchQuery = ''

// 当前打开的三点菜单 (用于点击外部关闭)
let _openMenuForSongId = null
let _openMenuElement = null
let _documentClickHandler = null
let _documentScrollHandler = null

// ============================================================
//  render() — 返回 HTML 字符串
// ============================================================

export function render(state) {
  _state = state
  const songs = state.songs || []
  const hasSongs = songs.length > 0

  return /* html */ `
    <div class="library-page lib-page" data-view="${_currentView}">

      ${_renderPageCSS()}

      ${_renderHeader(state)}

      ${hasSongs ? _renderFilterRow() : ''}

      <div class="lib-body" id="lib-body">
        ${hasSongs
          ? _renderSongs(songs, state)
          : _renderEmptyState()
        }
      </div>

    </div>
  `
}

// ============================================================
//  mount() — 绑定事件 + 订阅
// ============================================================

export function mount(container, state, app) {
  _container = container
  _state = state
  _app = app

  // --- 根级 click 委托 ---
  _rootClickHandler = (e) => _handleRootClick(e)
  container.addEventListener('click', _rootClickHandler)

  // --- 搜索 input ---
  _rootInputHandler = (e) => {
    if (e.target && e.target.id === 'lib-search-input') {
      const v = e.target.value
      _searchQuery = v
      _refreshList()
    }
  }
  container.addEventListener('input', _rootInputHandler)

  // --- Esc 关闭菜单 ---
  _rootKeydownHandler = (e) => {
    if (e.key === 'Escape' && _openMenuForSongId) {
      _closeOpenMenu()
    }
  }
  container.addEventListener('keydown', _rootKeydownHandler)

  // --- 订阅 store 变化 (歌曲变化时自动刷新) ---
  _unsubscribers.push(
    subscribe((path, newState) => {
      if (!_container || !container.isConnected) return
      if (path === 'songs' || path === 'currentSong' || path === 'isPlaying') {
        _state = newState
        if (path === 'currentSong' || path === 'isPlaying') {
          // 仅更新播放状态相关 UI, 不重建整个列表
          _updatePlayStates()
        } else if (path === 'songs') {
          // 歌曲数变化 → 重建整个 body
          _refreshList()
        }
      }
    })
  )
}

/**
 * 仅更新播放状态相关 UI (播放按钮图标、is-current 高亮), 不重建整个列表
 */
function _updatePlayStates() {
  if (!_container || !_state) return
  const state = _state
  const cur = state.currentSong
  const curId = cur ? (cur.id || cur._id) : null

  // 网格卡片
  const cards = _container.querySelectorAll('.lib-card')
  cards.forEach(card => {
    const sid = card.getAttribute('data-song-id')
    const isCurrent = curId && (sid === curId || (cur && (cur.id === sid || cur._id === sid)))
    card.classList.toggle('is-playing', !!isCurrent && !!state.isPlaying)
    const playBtn = card.querySelector('.lib-card-play')
    if (playBtn) {
      const title = card.getAttribute('aria-label') || ''
      playBtn.innerHTML = (isCurrent && state.isPlaying) ? icon('pause') : icon('play')
      playBtn.setAttribute('aria-label', ((isCurrent && state.isPlaying) ? '暂停 ' : '播放 ') + title)
    }
  })

  // 列表行
  const rows = _container.querySelectorAll('.lib-row')
  rows.forEach(row => {
    const sid = row.getAttribute('data-song-id')
    const isCurrent = curId && (sid === curId || (cur && (cur.id === sid || cur._id === sid)))
    row.classList.toggle('is-current', !!isCurrent)
    row.classList.toggle('is-playing', !!isCurrent && !!state.isPlaying)
    const playBtn = row.querySelector('.lib-row-btn.play')
    if (playBtn) {
      const title = row.querySelector('.lib-row-title')?.textContent || ''
      playBtn.innerHTML = (isCurrent && state.isPlaying) ? icon('pause') : icon('play')
      playBtn.setAttribute('aria-label', ((isCurrent && state.isPlaying) ? '暂停 ' : '播放 ') + title)
    }
  })
}

// ============================================================
//  unmount() — 清理
// ============================================================

export function unmount() {
  if (_container && _rootClickHandler) {
    _container.removeEventListener('click', _rootClickHandler)
  }
  if (_container && _rootInputHandler) {
    _container.removeEventListener('input', _rootInputHandler)
  }
  if (_container && _rootKeydownHandler) {
    _container.removeEventListener('keydown', _rootKeydownHandler)
  }

  _closeOpenMenu()
  _detachDocumentListeners()

  _unsubscribers.forEach(fn => { try { fn() } catch {} })
  _unsubscribers = []

  _container = null
  _state = null
  _app = null
  _rootClickHandler = null
  _rootInputHandler = null
  _rootKeydownHandler = null
}

// ============================================================
//  Header / Filter / Empty / CSS
// ============================================================

function _renderPageCSS() {
  return /* html */ `
    <style>
      .lib-page {
        max-width: 1200px;
        margin: 0 auto;
        padding: 0 0 var(--space-12);
        animation: libFadeIn 0.25s ease-out;
      }

      @keyframes libFadeIn {
        from { opacity: 0; transform: translateY(6px); }
        to   { opacity: 1; transform: translateY(0); }
      }

      /* ============ Header ============ */
      .lib-header {
        display: flex;
        align-items: center;
        gap: var(--space-4);
        padding: var(--space-8) 0 var(--space-6);
        flex-wrap: wrap;
      }
      .lib-header-title-wrap {
        display: flex;
        align-items: baseline;
        gap: var(--space-3);
        flex: 1 1 auto;
        min-width: 0;
      }
      .lib-title {
        font-size: 2rem;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: var(--color-text-primary);
        margin: 0;
        line-height: 1.1;
      }
      .lib-count {
        font-size: 0.875rem;
        color: var(--color-text-tertiary);
        font-weight: 500;
        font-variant-numeric: tabular-nums;
      }
      .lib-header-right {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex: 0 0 auto;
      }

      /* ============ Search ============ */
      .lib-search {
        position: relative;
        display: flex;
        align-items: center;
      }
      .lib-search-icon {
        position: absolute;
        left: 12px;
        width: 16px;
        height: 16px;
        color: var(--color-text-tertiary);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }
      .lib-search-input {
        width: 220px;
        height: 38px;
        padding: 0 12px 0 36px;
        background: var(--color-bg-elevated);
        border: 1px solid var(--color-border);
        border-radius: 999px;
        color: var(--color-text-primary);
        font-size: 0.875rem;
        outline: none;
        transition: all 0.18s ease;
      }
      .lib-search-input::placeholder {
        color: var(--color-text-tertiary);
      }
      .lib-search-input:focus {
        border-color: var(--color-accent);
        background: var(--color-bg-base);
        box-shadow: 0 0 0 3px rgba(255, 94, 58, 0.12);
        width: 260px;
      }

      /* ============ View toggle ============ */
      .lib-view-toggle {
        display: inline-flex;
        background: var(--color-bg-elevated);
        border: 1px solid var(--color-border);
        border-radius: 10px;
        padding: 3px;
        gap: 2px;
      }
      .lib-view-btn {
        width: 34px;
        height: 30px;
        border: 0;
        background: transparent;
        color: var(--color-text-tertiary);
        border-radius: 7px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
        padding: 0;
      }
      .lib-view-btn svg { width: 18px; height: 18px; }
      .lib-view-btn:hover { color: var(--color-text-primary); }
      .lib-view-btn.active {
        background: var(--color-text-primary);
        color: var(--color-bg-base);
      }

      /* ============ Filter chips ============ */
      .lib-filters {
        margin-bottom: var(--space-6);
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
      }
      .lib-filters::-webkit-scrollbar { display: none; }
      .lib-filters-inner {
        display: inline-flex;
        gap: var(--space-2);
        padding: 2px 0;
      }
      .lib-chip {
        flex: 0 0 auto;
        height: 32px;
        padding: 0 14px;
        border: 1px solid var(--color-border);
        background: var(--color-bg-elevated);
        color: var(--color-text-secondary);
        border-radius: 999px;
        font-size: 0.8125rem;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .lib-chip:hover {
        border-color: var(--color-text-tertiary);
        color: var(--color-text-primary);
      }
      .lib-chip.active {
        background: var(--color-text-primary);
        color: var(--color-bg-base);
        border-color: var(--color-text-primary);
      }
      .lib-chip-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--chip-color, var(--color-text-tertiary));
      }

      /* ============ Body fade transition ============ */
      .lib-body {
        position: relative;
        min-height: 200px;
      }

      /* ============ Grid view ============ */
      .lib-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: var(--space-6) var(--space-5);
        animation: libGridIn 0.22s ease-out;
      }
      @keyframes libGridIn {
        from { opacity: 0; transform: translateY(4px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      @media (max-width: 900px) {
        .lib-grid { grid-template-columns: repeat(2, 1fr); }
      }
      @media (max-width: 560px) {
        .lib-grid { grid-template-columns: 1fr; gap: var(--space-5); }
      }

      .lib-card {
        cursor: pointer;
        transition: transform 0.2s ease;
      }
      .lib-card:hover { transform: translateY(-2px); }
      .lib-card:active { transform: translateY(0); }

      .lib-card-cover {
        position: relative;
        aspect-ratio: 1 / 1;
        border-radius: 14px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 12px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04);
        transition: box-shadow 0.2s ease;
      }
      .lib-card:hover .lib-card-cover {
        box-shadow: 0 10px 24px rgba(0,0,0,0.12), 0 2px 4px rgba(0,0,0,0.06);
      }
      .lib-card-cover-char {
        color: rgba(255,255,255,0.95);
        font-size: 3rem;
        font-weight: 800;
        line-height: 1;
        user-select: none;
        text-shadow: 0 2px 8px rgba(0,0,0,0.15);
      }
      .lib-card-cover-shine {
        position: absolute;
        inset: 0;
        background: linear-gradient(160deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 50%);
        pointer-events: none;
      }
      .lib-card-play {
        position: absolute;
        right: 12px;
        bottom: 12px;
        width: 46px;
        height: 46px;
        border-radius: 50%;
        background: rgba(255,255,255,0.96);
        color: var(--color-text-primary);
        border: 0;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 14px rgba(0,0,0,0.18);
        opacity: 0;
        transform: scale(0.6) translateY(8px);
        transition: all 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .lib-card-play svg { width: 20px; height: 20px; }
      .lib-card:hover .lib-card-play {
        opacity: 1;
        transform: scale(1) translateY(0);
      }
      .lib-card-play:hover { background: #fff; transform: scale(1.08) translateY(0); }
      .lib-card.is-playing .lib-card-play {
        opacity: 1;
        transform: scale(1) translateY(0);
        background: var(--color-accent);
        color: #fff;
      }

      .lib-card-title {
        margin-top: var(--space-3);
        font-size: 0.9375rem;
        font-weight: 600;
        color: var(--color-text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.3;
      }
      .lib-card-meta {
        margin-top: 2px;
        font-size: 0.8125rem;
        color: var(--color-text-tertiary);
        display: flex;
        align-items: center;
        gap: 6px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .lib-card-meta-sep { opacity: 0.5; }

      /* ============ List view ============ */
      .lib-list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        background: var(--color-border);
        border-radius: 14px;
        overflow: hidden;
        animation: libGridIn 0.22s ease-out;
      }
      .lib-row {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding: 10px 14px;
        background: var(--color-bg-elevated);
        transition: background 0.15s ease;
      }
      .lib-row:hover { background: var(--color-bg-base); }
      .lib-row.is-current { background: rgba(255, 94, 58, 0.05); }

      .lib-row-cover {
        width: 48px;
        height: 48px;
        flex: 0 0 48px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-weight: 700;
        font-size: 1.125rem;
        position: relative;
        overflow: hidden;
        box-shadow: 0 2px 6px rgba(0,0,0,0.08);
      }
      .lib-row-cover::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(160deg, rgba(255,255,255,0.15) 0%, transparent 50%);
      }
      .lib-row-info {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .lib-row-title {
        font-size: 0.9375rem;
        font-weight: 600;
        color: var(--color-text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .lib-row-meta {
        font-size: 0.75rem;
        color: var(--color-text-tertiary);
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .lib-row-meta-sep { opacity: 0.5; }
      .lib-row-actions {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .lib-row-btn {
        width: 34px;
        height: 34px;
        border: 0;
        background: transparent;
        color: var(--color-text-secondary);
        border-radius: 8px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
        padding: 0;
      }
      .lib-row-btn svg { width: 18px; height: 18px; }
      .lib-row-btn:hover {
        background: var(--color-bg-elevated);
        color: var(--color-text-primary);
      }
      .lib-row-btn.play {
        background: var(--color-text-primary);
        color: var(--color-bg-base);
      }
      .lib-row-btn.play:hover {
        background: var(--color-accent);
        color: #fff;
        transform: scale(1.05);
      }
      .lib-row-btn.play svg { width: 16px; height: 16px; }
      .lib-row.is-playing .lib-row-btn.play {
        background: var(--color-accent);
        color: #fff;
      }

      /* ============ Three-dot menu dropdown ============ */
      .lib-menu {
        position: absolute;
        z-index: 50;
        min-width: 160px;
        background: var(--color-bg-elevated);
        border: 1px solid var(--color-border);
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.06);
        padding: 6px;
        animation: libMenuIn 0.15s ease-out;
      }
      @keyframes libMenuIn {
        from { opacity: 0; transform: translateY(-4px) scale(0.96); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }
      .lib-menu-item {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 9px 12px;
        border: 0;
        background: transparent;
        color: var(--color-text-primary);
        font-size: 0.875rem;
        font-weight: 500;
        border-radius: 8px;
        cursor: pointer;
        text-align: left;
        transition: background 0.12s ease;
      }
      .lib-menu-item:hover { background: var(--color-bg-base); }
      .lib-menu-item.danger { color: #E53935; }
      .lib-menu-item.danger:hover { background: rgba(229, 57, 53, 0.08); }
      .lib-menu-item svg { width: 16px; height: 16px; flex-shrink: 0; }
      .lib-menu-divider {
        height: 1px;
        background: var(--color-border);
        margin: 4px 0;
      }

      /* ============ Empty state ============ */
      .lib-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: var(--space-16) var(--space-6);
        text-align: center;
        animation: libFadeIn 0.3s ease-out;
      }
      .lib-empty-icon {
        width: 88px;
        height: 88px;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--color-accent), #FF8E53);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: var(--space-6);
        box-shadow: 0 8px 24px rgba(255, 94, 58, 0.25);
      }
      .lib-empty-icon svg { width: 44px; height: 44px; }
      .lib-empty-title {
        font-size: 1.25rem;
        font-weight: 700;
        color: var(--color-text-primary);
        margin: 0 0 var(--space-2);
      }
      .lib-empty-desc {
        font-size: 0.9375rem;
        color: var(--color-text-tertiary);
        margin: 0 0 var(--space-6);
        max-width: 320px;
      }
      .lib-empty-cta {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 12px 24px;
        background: var(--color-text-primary);
        color: var(--color-bg-base);
        border: 0;
        border-radius: 999px;
        font-size: 0.9375rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.18s ease;
        box-shadow: 0 4px 12px rgba(0,0,0,0.12);
      }
      .lib-empty-cta:hover {
        background: var(--color-accent);
        color: #fff;
        transform: translateY(-1px);
        box-shadow: 0 6px 18px rgba(255, 94, 58, 0.3);
      }
      .lib-empty-cta svg { width: 18px; height: 18px; }

      /* ============ No results (filtered to empty) ============ */
      .lib-no-results {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: var(--space-12) var(--space-6);
        color: var(--color-text-tertiary);
        text-align: center;
      }
      .lib-no-results-icon {
        width: 56px;
        height: 56px;
        margin-bottom: var(--space-4);
        opacity: 0.6;
      }
      .lib-no-results-icon svg { width: 100%; height: 100%; }
      .lib-no-results-text { font-size: 0.9375rem; }
      .lib-no-results-hint { font-size: 0.8125rem; margin-top: 4px; opacity: 0.7; }

      /* ============ View transitions ============ */
      .lib-page[data-view="grid"] .lib-list { display: none; }
      .lib-page[data-view="list"] .lib-grid { display: none; }
    </style>
  `
}

function _renderHeader(state) {
  const songs = state.songs || []
  const count = songs.length
  const countLabel = count > 0
    ? `${count} 首`
    : ''

  return /* html */ `
    <div class="lib-header">
      <div class="lib-header-title-wrap">
        <h1 class="lib-title">手稿</h1>
        ${countLabel ? `<span class="lib-count">${countLabel}</span>` : ''}
      </div>
      <div class="lib-header-right">
        <div class="lib-search">
          <span class="lib-search-icon">${icon('search')}</span>
          <input
            id="lib-search-input"
            class="lib-search-input"
            type="text"
            placeholder="搜索歌曲或风格"
            aria-label="搜索歌曲"
            value="${_escapeHTML(_searchQuery)}"
            autocomplete="off"
          />
        </div>
        <div class="lib-view-toggle" role="tablist" aria-label="视图切换">
          <button
            class="lib-view-btn${_currentView === 'grid' ? ' active' : ''}"
            data-view-btn="grid"
            role="tab"
            aria-selected="${_currentView === 'grid'}"
            aria-label="网格视图"
            title="网格视图"
          >${icon('grid')}</button>
          <button
            class="lib-view-btn${_currentView === 'list' ? ' active' : ''}"
            data-view-btn="list"
            role="tab"
            aria-selected="${_currentView === 'list'}"
            aria-label="列表视图"
            title="列表视图"
          >${icon('list')}</button>
        </div>
      </div>
    </div>
  `
}

function _renderFilterRow() {
  // "全部" + 来自 GENRES
  const allChip = /* html */ `
    <button
      class="lib-chip${_activeGenreId === 0 ? ' active' : ''}"
      data-genre-id="0"
      type="button"
    >全部</button>
  `

  const genreChips = GENRES.map(g => /* html */ `
    <button
      class="lib-chip${_activeGenreId === g.id ? ' active' : ''}"
      data-genre-id="${g.id}"
      type="button"
      style="--chip-color: ${g.solidColor};"
    >
      <span class="lib-chip-dot"></span>
      ${_escapeHTML(g.name)}
    </button>
  `).join('')

  return /* html */ `
    <div class="lib-filters" id="lib-filters">
      <div class="lib-filters-inner">
        ${allChip}
        ${genreChips}
      </div>
    </div>
  `
}

function _renderEmptyState() {
  return /* html */ `
    <div class="lib-empty">
      <div class="lib-empty-icon">${icon('musicNoteFilled')}</div>
      <h3 class="lib-empty-title">还没有作品</h3>
      <p class="lib-empty-desc">开始你的第一次 AI 音乐创作</p>
      <button class="lib-empty-cta" data-action="create" type="button">
        ${icon('plusCircle')}
        <span>开始创作</span>
      </button>
    </div>
  `
}

function _renderNoResults() {
  return /* html */ `
    <div class="lib-no-results">
      <div class="lib-no-results-icon">${icon('search')}</div>
      <div class="lib-no-results-text">没有找到匹配的歌曲</div>
      <div class="lib-no-results-hint">尝试切换风格或清空搜索</div>
    </div>
  `
}

// ============================================================
//  Songs render (grid + list) — uses filtered list
// ============================================================

function _renderSongs(songs, state) {
  const filtered = _filterSongs(songs)

  if (filtered.length === 0) {
    return _renderNoResults()
  }

  // 渲染两个视图, 用 CSS 互斥显示, 切换时无 DOM 重建
  return /* html */ `
    <div class="lib-grid" id="lib-grid">
      ${filtered.map((s, i) => _renderGridCard(s, i, state)).join('')}
    </div>
    <div class="lib-list" id="lib-list">
      ${filtered.map((s, i) => _renderListRow(s, i, state)).join('')}
    </div>
  `
}

function _renderGridCard(song, index, state) {
  const songId = song.id || song._id || `song-${index}`
  const title = song.title || '未命名歌曲'
  const { start, end } = _safeCoverColors(song)
  const firstChar = (title || '?').trim().charAt(0) || '?'
  const genreName = _getGenreName(song)
  const duration = formatDuration(song.duration || 0)

  const { isCurrent, isPlaying } = _getPlayState(song, songId, state)

  return /* html */ `
    <div
      class="lib-card${isCurrent ? ' is-playing' : ''}"
      data-song-id="${_escapeHTML(songId)}"
      data-action="open-song"
      role="button"
      tabindex="0"
      aria-label="${_escapeHTML(title)}"
    >
      <div class="lib-card-cover" style="background: linear-gradient(135deg, ${start}, ${end});">
        <div class="lib-card-cover-shine"></div>
        <span class="lib-card-cover-char">${_escapeHTML(firstChar)}</span>
        <button
          class="lib-card-play"
          data-action="card-play"
          aria-label="${isPlaying ? '暂停' : '播放'} ${_escapeHTML(title)}"
          type="button"
        >${isPlaying ? icon('pause') : icon('play')}</button>
      </div>
      <div class="lib-card-title">${_escapeHTML(title)}</div>
      <div class="lib-card-meta">
        <span>${_escapeHTML(genreName)}</span>
        <span class="lib-card-meta-sep">·</span>
        <span>${_escapeHTML(duration)}</span>
      </div>
    </div>
  `
}

function _renderListRow(song, index, state) {
  const songId = song.id || song._id || `song-${index}`
  const title = song.title || '未命名歌曲'
  const { start, end } = _safeCoverColors(song)
  const firstChar = (title || '?').trim().charAt(0) || '?'
  const genreName = _getGenreName(song)
  const duration = formatDuration(song.duration || 0)

  const { isCurrent, isPlaying } = _getPlayState(song, songId, state)

  return /* html */ `
    <div
      class="lib-row${isCurrent ? ' is-current' : ''}${isPlaying ? ' is-playing' : ''}"
      data-song-id="${_escapeHTML(songId)}"
    >
      <div class="lib-row-cover" style="background: linear-gradient(135deg, ${start}, ${end});">
        ${_escapeHTML(firstChar)}
      </div>
      <div class="lib-row-info">
        <div class="lib-row-title">${_escapeHTML(title)}</div>
        <div class="lib-row-meta">
          <span>${_escapeHTML(genreName)}</span>
          <span class="lib-row-meta-sep">·</span>
          <span>${_escapeHTML(duration)}</span>
        </div>
      </div>
      <div class="lib-row-actions">
        <button
          class="lib-row-btn play"
          data-action="row-play"
          data-song-id="${_escapeHTML(songId)}"
          aria-label="${isPlaying ? '暂停' : '播放'} ${_escapeHTML(title)}"
          type="button"
        >${isPlaying ? icon('pause') : icon('play')}</button>
        <button
          class="lib-row-btn"
          data-action="row-menu"
          data-song-id="${_escapeHTML(songId)}"
          aria-label="更多操作"
          aria-haspopup="menu"
          type="button"
        >${icon('moreVertical')}</button>
      </div>
    </div>
  `
}

// ============================================================
//  Filter / State helpers
// ============================================================

function _filterSongs(songs) {
  let result = songs
  if (_activeGenreId && _activeGenreId !== 0) {
    result = result.filter(s => _matchesGenre(s, _activeGenreId))
  }
  const q = (_searchQuery || '').trim().toLowerCase()
  if (q) {
    result = result.filter(s => {
      const title = (s.title || '').toLowerCase()
      const genre = _getGenreName(s).toLowerCase()
      return title.includes(q) || genre.includes(q)
    })
  }
  return result
}

function _matchesGenre(song, genreId) {
  if (!song) return false
  if (typeof song.genre === 'object' && song.genre) {
    return Number(song.genre.id) === Number(genreId)
  }
  if (typeof song.genreId !== 'undefined' && song.genreId !== null) {
    return Number(song.genreId) === Number(genreId)
  }
  if (typeof song.genre === 'string' || typeof song.genre === 'number') {
    const g = GENRES.find(x => x.id === Number(genreId))
    if (!g) return false
    const name = String(song.genre).toLowerCase()
    return name === g.name.toLowerCase() || name === g.prompt.toLowerCase()
  }
  return false
}

function _getGenreName(song) {
  if (!song) return '未知'
  if (typeof song.genre === 'object' && song.genre && song.genre.name) {
    return song.genre.name
  }
  if (song.genreName) return String(song.genreName)
  if (typeof song.genre === 'string') return song.genre
  if (typeof song.genre === 'number') {
    const g = GENRES.find(x => x.id === song.genre)
    return g ? g.name : '未知'
  }
  return '未知'
}

function _getPlayState(song, songId, state) {
  const cur = state && state.currentSong
  if (!cur) return { isCurrent: false, isPlaying: false }
  const same = (cur.id && cur.id === songId) ||
               (cur._id && cur._id === songId) ||
               (song && (cur.id === song.id || cur._id === song._id))
  return {
    isCurrent: !!same,
    isPlaying: !!same && !!state.isPlaying
  }
}

function _safeCoverColors(song) {
  try {
    const c = resolveCoverColors(song.coverGradient, song.coverGradientEnd)
    return { start: c.start || '#FF5E3A', end: c.end || '#E55030' }
  } catch {
    return { start: '#FF5E3A', end: '#E55030' }
  }
}

// ============================================================
//  事件处理 — 根级 click 委托
// ============================================================

function _handleRootClick(e) {
  if (!_app) return

  // 1. 三点菜单项
  const menuItem = e.target.closest('[data-menu-action]')
  if (menuItem) {
    e.stopPropagation()
    const action = menuItem.getAttribute('data-menu-action')
    const songId = menuItem.getAttribute('data-song-id')
    if (songId) _handleMenuAction(action, songId)
    return
  }

  // 2. 三点菜单按钮
  const menuBtn = e.target.closest('[data-action="row-menu"]')
  if (menuBtn) {
    e.stopPropagation()
    const songId = menuBtn.getAttribute('data-song-id')
    if (songId) _openMenu(menuBtn, songId)
    return
  }

  // 3. 列表行播放按钮
  const rowPlay = e.target.closest('[data-action="row-play"]')
  if (rowPlay) {
    e.stopPropagation()
    const songId = rowPlay.getAttribute('data-song-id')
    if (songId) _togglePlaySong(songId)
    return
  }

  // 4. 网格卡片上的播放按钮
  const cardPlay = e.target.closest('[data-action="card-play"]')
  if (cardPlay) {
    e.stopPropagation()
    const card = cardPlay.closest('.lib-card')
    if (card) {
      const songId = card.getAttribute('data-song-id')
      if (songId) _togglePlaySong(songId)
    }
    return
  }

  // 5. 网格卡片本体点击 → 进入播放页
  const card = e.target.closest('[data-action="open-song"]')
  if (card) {
    const songId = card.getAttribute('data-song-id')
    if (songId) _openSong(songId)
    return
  }

  // 6. 视图切换按钮
  const viewBtn = e.target.closest('[data-view-btn]')
  if (viewBtn) {
    const v = viewBtn.getAttribute('data-view-btn')
    if (v && v !== _currentView) {
      _currentView = v
      _updateViewAttribute()
      _updateViewButtons()
    }
    return
  }

  // 7. 风格筛选芯片
  const chip = e.target.closest('[data-genre-id]')
  if (chip) {
    const id = parseInt(chip.getAttribute('data-genre-id'), 10) || 0
    if (id !== _activeGenreId) {
      _activeGenreId = id
      _updateChipStates()
      _refreshList()
    }
    return
  }

  // 8. 空态 CTA (创建)
  const cta = e.target.closest('[data-action="create"]')
  if (cta) {
    _app.navigate('create')
    return
  }
}

// ============================================================
//  行为
// ============================================================

function _openSong(songId) {
  if (!_app) return
  _app.navigate('play')
  setTimeout(() => {
    window.dispatchEvent(new CustomEvent('home:play-song', { detail: { songId } }))
  }, 120)
}

function _togglePlaySong(songId) {
  if (!_app || !_app.audioPlayer) return
  const state = getState()
  const currentSong = state.currentSong
  const isCurrent = currentSong && (
    currentSong.id === songId ||
    currentSong._id === songId
  )

  if (isCurrent) {
    if (state.isPlaying) {
      _app.audioPlayer.pause()
    } else {
      _app.audioPlayer.resume()
    }
  } else {
    const song = state.songs.find(s => s.id === songId || s._id === songId)
    if (!song) {
      _app.showToast && _app.showToast('找不到该歌曲', 'error')
      return
    }
    if (!song.audioUrl) {
      _app.showToast && _app.showToast('该歌曲暂无音频', 'warning')
      return
    }
    _app.audioPlayer.playSong(song)
    _app.showToast && _app.showToast('正在播放: ' + (song.title || '未知歌曲'), 'info')
  }
}

function _handleMenuAction(action, songId) {
  if (!_app) return
  const state = getState()
  const song = state.songs.find(s => s.id === songId || s._id === songId)
  if (!song) {
    _app.showToast && _app.showToast('歌曲不存在', 'error')
    return
  }

  switch (action) {
    case 'share':
      _shareSong(song)
      break
    case 'download':
      _downloadSong(song)
      break
    case 'delete':
      _confirmDeleteSong(song)
      break
    default:
      break
  }
}

function _shareSong(song) {
  const title = song.title || '未命名歌曲'
  const text = `🎵 ${title} — 用智曲AI 创作`

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      _app.showToast && _app.showToast('已复制分享文案', 'success')
    }).catch(() => {
      _fallbackCopy(text)
    })
  } else {
    _fallbackCopy(text)
  }
}

function _fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    if (ok) {
      _app.showToast && _app.showToast('已复制分享文案', 'success')
    } else {
      _app.showToast && _app.showToast('复制失败', 'error')
    }
  } catch {
    _app.showToast && _app.showToast('复制失败', 'error')
  }
}

function _downloadSong(song) {
  if (!song.audioUrl) {
    _app.showToast && _app.showToast('该歌曲暂无音频可下载', 'warning')
    return
  }
  try {
    const a = document.createElement('a')
    a.href = song.audioUrl
    a.download = (song.title || 'untitled') + '.mp3'
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    _app.showToast && _app.showToast('开始下载', 'success')
  } catch {
    _app.showToast && _app.showToast('下载失败', 'error')
  }
}

function _confirmDeleteSong(song) {
  if (!_app || !_app.showModal) {
    // 兜底: 直接 confirm
    if (window.confirm(`确定要删除「${song.title || '该歌曲'}」吗？`)) {
      _doDelete(song)
    }
    return
  }

  const content = `
    <p style="margin: 0; color: var(--color-text-secondary); line-height: 1.6;">
      确定要删除 <strong style="color: var(--color-text-primary);">「${_escapeHTML(song.title || '该歌曲')}」</strong> 吗？
    </p>
    <p style="margin: 12px 0 0; font-size: 0.8125rem; color: var(--color-text-tertiary);">
      此操作不可撤销,歌曲及其歌词将永久删除。
    </p>
  `
  const footer = `
    <button class="btn btn-ghost" id="lib-cancel-delete" type="button">取消</button>
    <button class="btn btn-danger" id="lib-confirm-delete" type="button">删除</button>
  `

  _app.showModal({
    title: '删除歌曲',
    content,
    footer,
    size: 'sm',
    onClose: () => {}
  })

  // 模态框 DOM 是异步插入的, 需要 microtask 后绑定
  requestAnimationFrame(() => {
    const cancel = document.getElementById('lib-cancel-delete')
    const confirm = document.getElementById('lib-confirm-delete')
    if (cancel) {
      cancel.addEventListener('click', () => _app.closeModal && _app.closeModal())
    }
    if (confirm) {
      confirm.addEventListener('click', () => {
        _app.closeModal && _app.closeModal()
        _doDelete(song)
      })
    }
  })
}

function _doDelete(song) {
  try {
    _closeOpenMenu()
    removeSong(song.id || song._id)
    _app.showToast && _app.showToast('已删除', 'success')
  } catch (err) {
    console.error('[Library] 删除失败:', err)
    _app.showToast && _app.showToast('删除失败', 'error')
  }
}

// ============================================================
//  三点菜单
// ============================================================

function _openMenu(anchorBtn, songId) {
  // 同一行再次点击 → 关闭
  if (_openMenuForSongId === songId) {
    _closeOpenMenu()
    return
  }

  _closeOpenMenu()

  const row = anchorBtn.closest('.lib-row')
  if (!row) return

  const menu = document.createElement('div')
  menu.className = 'lib-menu'
  menu.setAttribute('data-song-id', songId)
  menu.innerHTML = /* html */ `
    <button class="lib-menu-item" data-menu-action="share" data-song-id="${_escapeHTML(songId)}" type="button">
      ${icon('share')}
      <span>分享</span>
    </button>
    <button class="lib-menu-item" data-menu-action="download" data-song-id="${_escapeHTML(songId)}" type="button">
      ${icon('download')}
      <span>下载</span>
    </button>
    <div class="lib-menu-divider"></div>
    <button class="lib-menu-item danger" data-menu-action="delete" data-song-id="${_escapeHTML(songId)}" type="button">
      ${icon('trash')}
      <span>删除</span>
    </button>
  `

  document.body.appendChild(menu)

  // 定位: 锚按钮下方, 右对齐
  const rect = anchorBtn.getBoundingClientRect()
  const menuRect = menu.getBoundingClientRect()
  const top = rect.bottom + 6
  let left = rect.right - menuRect.width
  if (left < 8) left = 8
  if (left + menuRect.width > window.innerWidth - 8) {
    left = window.innerWidth - menuRect.width - 8
  }

  menu.style.top = top + 'px'
  menu.style.left = left + 'px'

  _openMenuForSongId = songId
  _openMenuElement = menu

  // 绑定外部点击关闭
  _attachDocumentListeners()
}

function _closeOpenMenu() {
  if (_openMenuElement && _openMenuElement.parentNode) {
    _openMenuElement.parentNode.removeChild(_openMenuElement)
  }
  _openMenuElement = null
  _openMenuForSongId = null
  _detachDocumentListeners()
}

function _attachDocumentListeners() {
  if (_documentClickHandler) return
  _documentClickHandler = (e) => {
    if (!_openMenuElement) return
    if (e.target.closest('.lib-menu')) return
    if (e.target.closest('[data-action="row-menu"]')) return
    _closeOpenMenu()
  }
  _documentScrollHandler = () => _closeOpenMenu()
  // 用 capture 阶段, 避免被库内部 stopPropagation 阻断
  document.addEventListener('click', _documentClickHandler, true)
  document.addEventListener('scroll', _documentScrollHandler, true)
  window.addEventListener('resize', _documentScrollHandler, true)
}

function _detachDocumentListeners() {
  if (_documentClickHandler) {
    document.removeEventListener('click', _documentClickHandler, true)
    _documentClickHandler = null
  }
  if (_documentScrollHandler) {
    document.removeEventListener('scroll', _documentScrollHandler, true)
    window.removeEventListener('resize', _documentScrollHandler, true)
    _documentScrollHandler = null
  }
}

// ============================================================
//  DOM 更新
// ============================================================

function _updateViewAttribute() {
  if (!_container) return
  const page = _container.querySelector('.lib-page')
  if (page) page.setAttribute('data-view', _currentView)
}

function _updateViewButtons() {
  if (!_container) return
  const btns = _container.querySelectorAll('[data-view-btn]')
  btns.forEach(btn => {
    const v = btn.getAttribute('data-view-btn')
    const isActive = v === _currentView
    btn.classList.toggle('active', isActive)
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false')
  })
}

function _updateChipStates() {
  if (!_container) return
  const chips = _container.querySelectorAll('[data-genre-id]')
  chips.forEach(chip => {
    const id = parseInt(chip.getAttribute('data-genre-id'), 10) || 0
    chip.classList.toggle('active', id === _activeGenreId)
  })
}

function _refreshList() {
  if (!_container || !_state) return
  const body = _container.querySelector('#lib-body')
  if (!body) return

  const songs = _state.songs || []
  const filtered = _filterSongs(songs)

  if (filtered.length === 0) {
    // 区分 "真没歌" 还是 "过滤后无结果"
    if (songs.length === 0) {
      body.innerHTML = _renderEmptyState()
    } else {
      body.innerHTML = _renderNoResults()
    }
    return
  }

  // 同时渲染 grid + list, CSS 互斥显示
  body.innerHTML = /* html */ `
    <div class="lib-grid" id="lib-grid">
      ${filtered.map((s, i) => _renderGridCard(s, i, _state)).join('')}
    </div>
    <div class="lib-list" id="lib-list">
      ${filtered.map((s, i) => _renderListRow(s, i, _state)).join('')}
    </div>
  `
}

// ============================================================
//  工具
// ============================================================

function _escapeHTML(str) {
  if (str === null || str === undefined) return ''
  if (typeof str !== 'string') str = String(str)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
