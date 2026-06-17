/**
 * 智曲AI Web — Home / 灵感页面
 *
 * 主落地页，包含四个区块：
 *   1. Hero — 快速灵感输入
 *   2. 音乐风格 — 风格快捷入口
 *   3. 最近作品 — 歌曲卡片网格
 *   4. 灵感推荐 — 灵感卡片
 */

import { getState, setState, GENRES, INSPIRATIONS, resolveCoverColors } from '../store.js'
import { icon } from '../app.js'

// ============================================================
//  内部状态（事件处理器引用，用于 unmount 清理）
// ============================================================

let _container = null
let _state = null
let _app = null

// 事件处理器引用
let _submitHandler = null
let _genreClickHandler = null
let _songClickHandler = null
let _viewAllHandler = null
let _inspirationClickHandler = null
let _textareaKeyHandler = null

// ============================================================
//  render() — 返回 HTML 字符串
// ============================================================

export function render(state) {
  _state = state

  const songs = state.songs || []
  const recentSongs = songs.slice(0, 6)

  return /* html */ `
    <div class="home-page inspiration-page">

      ${_renderHeroSection()}
      ${_renderGenreSection()}
      ${_renderRecentSongsSection(recentSongs, state)}
      ${_renderInspirationSection()}

    </div>
  `
}

// ============================================================
//  mount() — 绑定事件监听器
// ============================================================

export function mount(container, state, app) {
  _container = container
  _state = state
  _app = app

  // --- 快速创作：按钮点击 ---
  const submitBtn = container.querySelector('#hero-submit-btn')
  if (submitBtn) {
    _submitHandler = () => _handleQuickCreate(container)
    submitBtn.addEventListener('click', _submitHandler)
  }

  // --- 快速创作：Enter 键提交 ---
  const textarea = container.querySelector('#hero-textarea')
  if (textarea) {
    _textareaKeyHandler = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        _handleQuickCreate(container)
      }
    }
    textarea.addEventListener('keydown', _textareaKeyHandler)

    // 字数统计
    textarea.addEventListener('input', () => {
      const count = container.querySelector('#hero-char-count')
      if (count) {
        const len = textarea.value.length
        count.textContent = len
        count.className = 'quick-input-count' + (len > 200 ? ' text-accent' : '')
      }
    })
  }

  // --- 音乐风格芯片点击 ---
  _genreClickHandler = (e) => {
    const chip = e.target.closest('.chip')
    if (!chip) return
    const genreId = chip.getAttribute('data-genre-id')
    if (genreId) {
      app.navigate('create')
      // 延迟设置，确保 create 页面已加载
      setTimeout(() => {
        const event = new CustomEvent('home:preselect-genre', {
          detail: { genreId: parseInt(genreId) }
        })
        window.dispatchEvent(event)
      }, 100)
    }
  }

  const genreScroll = container.querySelector('#genre-scroll')
  if (genreScroll) {
    genreScroll.addEventListener('click', _genreClickHandler)
  }

  // --- 歌曲卡片点击（跳转到播放页）---
  _songClickHandler = (e) => {
    // 如果点击的是播放按钮，不处理导航
    if (e.target.closest('.song-grid-play-btn') || e.target.closest('.play-overlay-btn')) return

    const card = e.target.closest('.song-grid-card')
    if (!card) return

    const songId = card.getAttribute('data-song-id')
    if (songId) {
      app.navigate('play')
      setTimeout(() => {
        const event = new CustomEvent('home:play-song', {
          detail: { songId }
        })
        window.dispatchEvent(event)
      }, 100)
    }
  }

  const songGrid = container.querySelector('#recent-songs-grid')
  if (songGrid) {
    songGrid.addEventListener('click', _songClickHandler)
  }

  // --- 歌曲播放按钮点击 ---
  const playBtnHandler = (e) => {
    const playBtn = e.target.closest('.song-grid-play-btn') || e.target.closest('.play-overlay-btn')
    if (!playBtn) return

    e.stopPropagation()

    const card = playBtn.closest('.song-grid-card')
    if (!card) return

    const songId = card.getAttribute('data-song-id')
    if (!songId) return

    _togglePlayForSongCard(songId)
  }

  if (songGrid) {
    songGrid.addEventListener('click', playBtnHandler)
  }

  // --- "查看全部" 链接 ---
  _viewAllHandler = (e) => {
    const link = e.target.closest('#view-all-songs')
    if (!link) return
    e.preventDefault()
    app.navigate('library')
  }

  const viewAllLink = container.querySelector('#view-all-songs')
  if (viewAllLink) {
    viewAllLink.addEventListener('click', _viewAllHandler)
  }

  // --- 灵感卡片点击 ---
  _inspirationClickHandler = (e) => {
    const card = e.target.closest('.inspiration-card')
    if (!card) return

    const inspirationId = card.getAttribute('data-inspiration-id')
    const title = card.getAttribute('data-inspiration-title')
    const desc = card.getAttribute('data-inspiration-desc')

    if (inspirationId) {
      app.navigate('create')
      setTimeout(() => {
        const event = new CustomEvent('home:preselect-inspiration', {
          detail: { inspirationId, title, desc }
        })
        window.dispatchEvent(event)
      }, 100)
    }
  }

  const inspGrid = container.querySelector('#inspiration-grid')
  if (inspGrid) {
    inspGrid.addEventListener('click', _inspirationClickHandler)
  }
}

// ============================================================
//  unmount() — 清理事件监听器
// ============================================================

export function unmount() {
  if (_submitHandler && _container) {
    const submitBtn = _container.querySelector('#hero-submit-btn')
    if (submitBtn) submitBtn.removeEventListener('click', _submitHandler)
    _submitHandler = null
  }

  if (_textareaKeyHandler && _container) {
    const textarea = _container.querySelector('#hero-textarea')
    if (textarea) textarea.removeEventListener('keydown', _textareaKeyHandler)
    _textareaKeyHandler = null
  }

  if (_genreClickHandler && _container) {
    const genreScroll = _container.querySelector('#genre-scroll')
    if (genreScroll) genreScroll.removeEventListener('click', _genreClickHandler)
    _genreClickHandler = null
  }

  if (_songClickHandler && _container) {
    const songGrid = _container.querySelector('#recent-songs-grid')
    if (songGrid) songGrid.removeEventListener('click', _songClickHandler)
    _songClickHandler = null
  }

  if (_viewAllHandler && _container) {
    const viewAllLink = _container.querySelector('#view-all-songs')
    if (viewAllLink) viewAllLink.removeEventListener('click', _viewAllHandler)
    _viewAllHandler = null
  }

  if (_inspirationClickHandler && _container) {
    const inspGrid = _container.querySelector('#inspiration-grid')
    if (inspGrid) inspGrid.removeEventListener('click', _inspirationClickHandler)
    _inspirationClickHandler = null
  }

  _container = null
  _state = null
  _app = null
}

// ============================================================
//  区块渲染函数（纯 HTML 生成）
// ============================================================

function _renderHeroSection() {
  return /* html */ `
    <section class="hero-section" style="position: relative; overflow: hidden;">
      ${_renderFloatingNotes()}

      <div class="hero-badge animate-fade-in">
        <span class="hero-badge-dot"></span>
        <span>AI 音乐创作</span>
      </div>

      <h1 class="hero-heading animate-slide-up">
        今天想写<span class="hero-heading-gradient">什么样</span>的歌？
      </h1>

      <p class="hero-subtitle animate-slide-up" style="animation-delay:0.05s;">
        用 AI 把你的灵感变成旋律
      </p>

      ${_renderQuickInput()}
    </section>
  `
}

function _renderFloatingNotes() {
  // 装饰性浮动音符（CSS 形状）
  return /* html */ `
    <style>
      .floating-notes {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 280px;
        pointer-events: none;
        overflow: hidden;
        z-index: 0;
      }

      .floating-note {
        position: absolute;
        opacity: 0;
        animation: floatNote 6s ease-in-out infinite;
      }

      .floating-note svg {
        filter: drop-shadow(0 2px 4px rgba(0,0,0,0.04));
      }

      .floating-note:nth-child(1) { left: 8%;  top: 20%; animation-delay: 0s;   animation-duration: 6.5s; }
      .floating-note:nth-child(2) { left: 25%; top: 50%; animation-delay: 1.2s; animation-duration: 7s; }
      .floating-note:nth-child(3) { left: 45%; top: 15%; animation-delay: 2.5s; animation-duration: 5.8s; }
      .floating-note:nth-child(4) { left: 65%; top: 40%; animation-delay: 0.8s; animation-duration: 6.2s; }
      .floating-note:nth-child(5) { left: 78%; top: 10%; animation-delay: 1.8s; animation-duration: 7.2s; }
      .floating-note:nth-child(6) { left: 88%; top: 55%; animation-delay: 3.2s; animation-duration: 5.5s; }
      .floating-note:nth-child(7) { left: 55%; top: 65%; animation-delay: 2.0s; animation-duration: 6.8s; }
      .floating-note:nth-child(8) { left: 15%; top: 70%; animation-delay: 4.0s; animation-duration: 6.0s; }

      .floating-note-double {
        position: absolute;
        opacity: 0;
        animation: floatNote 8s ease-in-out infinite;
      }

      .floating-note-double:nth-child(9)  { left: 35%; top: 5%;  animation-delay: 0.6s; animation-duration: 7.5s; }
      .floating-note-double:nth-child(10) { left: 70%; top: 30%; animation-delay: 3.6s; animation-duration: 6.8s; }

      @keyframes floatNote {
        0%   { opacity: 0; transform: translateY(30px) rotate(-5deg) scale(0.8); }
        15%  { opacity: 0.35; }
        40%  { opacity: 0.55; transform: translateY(-18px) rotate(3deg) scale(1.05); }
        65%  { opacity: 0.35; }
        85%  { opacity: 0.12; transform: translateY(-30px) rotate(-2deg) scale(0.9); }
        100% { opacity: 0; transform: translateY(-40px) rotate(5deg) scale(0.75); }
      }
    </style>

    <div class="floating-notes">
      <!-- 单音符 -->
      <div class="floating-note" style="color: var(--color-accent);">${icon('musicNote')}</div>
      <div class="floating-note" style="color: var(--color-accent-subtle); width:18px; height:18px;">${icon('musicNote')}</div>
      <div class="floating-note" style="color: #FF8E53; width: 14px; height: 14px;">${icon('musicNote')}</div>
      <div class="floating-note" style="color: var(--color-text-tertiary); width: 16px; height: 16px;">${icon('musicNote')}</div>
      <div class="floating-note" style="color: var(--color-accent); width: 12px; height: 12px;">${icon('musicNote')}</div>
      <div class="floating-note" style="color: #FF8E53; width: 20px; height: 20px;">${icon('musicNote')}</div>
      <div class="floating-note" style="color: var(--color-text-tertiary); width: 15px; height: 15px;">${icon('musicNote')}</div>
      <div class="floating-note" style="color: var(--color-accent-subtle); width: 13px; height: 13px;">${icon('musicNote')}</div>
      <!-- 双音符 -->
      <div class="floating-note-double" style="color: var(--color-accent-subtle); width: 22px; height: 22px;">${icon('musicNoteFilled')}</div>
      <div class="floating-note-double" style="color: #FF8E53; width: 17px; height: 17px;">${icon('musicNoteFilled')}</div>
    </div>
  `
}

function _renderQuickInput() {
  return /* html */ `
    <div class="quick-input animate-slide-up" style="animation-delay: 0.1s; position: relative; z-index: 1;">
      <div class="quick-input-card" id="quick-input-card" style="border-left: 3px solid var(--color-accent);">
        <textarea
          id="hero-textarea"
          class="quick-input-textarea"
          placeholder="描述你的灵感，比如「雨夜的爵士咖啡馆」"
          maxlength="300"
          rows="3"
          aria-label="描述你的灵感"
        ></textarea>
        <div class="quick-input-footer">
          <span class="quick-input-count" id="hero-char-count">0</span>
          <button
            id="hero-submit-btn"
            class="quick-input-submit"
            aria-label="快速创作"
          >
            快速创作
          </button>
        </div>
      </div>
    </div>
  `
}

function _renderGenreSection() {
  const genreChips = GENRES.map(g => /* html */ `
    <button
      class="chip"
      data-genre-id="${g.id}"
      style="--chip-color: ${g.solidColor}; border-color: ${g.solidColor}20;"
      aria-label="${g.name}风格"
    >
      <span style="width: 8px; height: 8px; border-radius: 50%; background: ${g.solidColor}; flex-shrink: 0;"></span>
      ${g.name}
    </button>
  `).join('')

  return /* html */ `
    <section class="genre-section" style="margin-bottom: var(--space-10);">
      <div class="section-header">
        <h2 class="section-header-title">
          <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--color-accent); margin-right: var(--space-2); vertical-align: middle;"></span>
          音乐风格
        </h2>
      </div>
      <div class="chip-group-scroll" id="genre-scroll">
        ${genreChips}
      </div>
    </section>
  `
}

function _renderRecentSongsSection(songs, state) {
  const hasSongs = songs.length > 0

  const gridHTML = hasSongs
    ? songs.map((song, i) => _renderSongCard(song, i, state)).join('')
    : _renderEmptyState('还没有创作歌曲', '开始创作你的第一首歌吧', 'create')

  return /* html */ `
    <section class="recent-songs">
      <div class="section-header">
        <h2 class="section-header-title">
          <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--color-accent); margin-right: var(--space-2); vertical-align: middle;"></span>
          最近作品
        </h2>
        ${songs.length > 6 ? /* html */ `
          <a href="#/library" id="view-all-songs" class="section-header-action" style="display: inline-flex; align-items: center; gap: var(--space-1);">
            查看全部
            <span style="width: 16px; height: 16px; display: inline-flex; align-items: center;">${icon('chevronRight')}</span>
          </a>
        ` : ''}
      </div>
      <div class="song-grid" id="recent-songs-grid">
        ${gridHTML}
      </div>
    </section>
  `
}

function _renderSongCard(song, index, state) {
  const songId = song.id || song._id || `song-${index}`
  const title = song.title || '未命名歌曲'

  // 获取封面渐变色
  let gradientStart, gradientEnd
  try {
    const colors = resolveCoverColors(song.coverGradient, song.coverGradientEnd)
    gradientStart = colors.start
    gradientEnd = colors.end
  } catch {
    gradientStart = '#FF5E3A'
    gradientEnd = '#E55030'
  }

  // 封面首字
  const firstChar = title.charAt(0)

  // 风格名称
  const genreName = (song.genre && typeof song.genre === 'object' && song.genre.name)
    ? song.genre.name
    : (song.genreName || (typeof song.genre === 'string' ? song.genre : '未知'))

  // 日期
  let dateStr = ''
  if (song.createdAt) {
    const d = new Date(song.createdAt)
    if (!isNaN(d.getTime())) {
      dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
  }

  // 当前是否正在播放这首歌
  const isCurrentSong = state.currentSong && (
    state.currentSong.id === songId ||
    state.currentSong._id === songId ||
    state.currentSong.id === song.id ||
    state.currentSong._id === song._id
  )
  const isThisPlaying = isCurrentSong && state.isPlaying

  return /* html */ `
    <div class="song-grid-card" data-song-id="${songId}" aria-label="${title}">
      <div class="song-grid-cover"
        style="background: linear-gradient(135deg, ${gradientStart}, ${gradientEnd});">
        <span style="
          color: rgba(255,255,255,0.95);
          font-size: 2.5rem;
          font-weight: 800;
          line-height: 1;
          user-select: none;
          text-shadow: 0 2px 8px rgba(0,0,0,0.15);
        ">${_escapeHTML(firstChar)}</span>
        <div class="song-grid-cover-overlay">
          <button class="song-grid-play-btn" aria-label="${isThisPlaying ? '暂停' : '播放'} ${title}">
            ${isThisPlaying ? icon('pause') : icon('play')}
          </button>
        </div>
      </div>
      <div class="song-grid-title">${_escapeHTML(title)}</div>
      <div class="song-grid-meta">${_escapeHTML(genreName)}${dateStr ? ' <span style="color: var(--color-text-tertiary);">' + dateStr + '</span>' : ''}</div>
    </div>
  `
}

function _renderEmptyState(title, desc, navigateTo) {
  return /* html */ `
    <div class="empty-state" style="grid-column: 1 / -1; padding: var(--space-12) var(--space-6);">
      <div class="empty-state-icon">
        ${icon('musicNote')}
      </div>
      <h3 class="empty-state-title">${_escapeHTML(title)}</h3>
      <p class="empty-state-desc">${_escapeHTML(desc)}</p>
      <a class="btn btn-primary" href="#/${navigateTo}">
        ${icon('plusCircle')}
        <span style="margin-left: var(--space-2);">开始创作</span>
      </a>
    </div>
  `
}

function _renderInspirationSection() {
  // 4 种灵感主题色，循环分配
  const inspirationColors = [
    { accent: '#FF5E3A', hover: '#E55030' }, // 珊瑚橙
    { accent: '#6C5CE7', hover: '#5849C2' }, // 紫罗兰
    { accent: '#00B894', hover: '#00997A' }, // 翡翠绿
    { accent: '#FDCB6E', hover: '#E5B450' }  // 暖黄
  ]

  const cards = INSPIRATIONS.map((insp, i) => {
    const colors = inspirationColors[i % inspirationColors.length]
    return /* html */ `
    <div
      class="inspiration-card"
      data-inspiration-id="${insp.id}"
      data-inspiration-title="${_escapeHTML(insp.title)}"
      data-inspiration-desc="${_escapeHTML(insp.description)}"
      role="button"
      tabindex="0"
      aria-label="灵感: ${insp.title}"
      style="--inspiration-accent: ${colors.accent}; --inspiration-accent-hover: ${colors.hover};"
    >
      <div class="inspiration-card-icon" style="background: ${colors.accent}1A; color: ${colors.accent};">
        ${icon('sparkles')}
      </div>
      <div class="inspiration-card-body">
        <div class="inspiration-card-title">${_escapeHTML(insp.title)}</div>
        <div class="inspiration-card-desc">${_escapeHTML(insp.description)}</div>
      </div>
      <div class="inspiration-card-arrow">
        ${icon('chevronRight')}
      </div>
    </div>
  `
  }).join('')

  return /* html */ `
    <section class="inspiration-section" style="margin-bottom: var(--space-8);">
      <div class="section-header">
        <h2 class="section-header-title">
          <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--color-accent); margin-right: var(--space-2); vertical-align: middle;"></span>
          灵感推荐
        </h2>
      </div>
      <div class="inspiration-grid" id="inspiration-grid">
        ${cards}
      </div>
    </section>
  `
}

// ============================================================
//  交互处理函数
// ============================================================

/**
 * 快速创作 — 收集输入内容，导航到创作页面并预填
 */
function _handleQuickCreate(container) {
  if (!_app) return

  const textarea = container.querySelector('#hero-textarea')
  if (!textarea) return

  const text = textarea.value.trim()
  if (!text) {
    _app.showToast('请输入你的灵感描述', 'warning')
    textarea.focus()
    return
  }

  // 导航到创作页，预填灵感
  _app.navigate('create')

  // 延迟发送预填事件，等待 create 页面加载
  setTimeout(() => {
    const event = new CustomEvent('home:preselect-inspiration', {
      detail: {
        inspirationId: null,
        title: text,
        desc: text
      }
    })
    window.dispatchEvent(event)
  }, 150)
}

/**
 * 切换歌曲卡片上的播放/暂停
 */
function _togglePlayForSongCard(songId) {
  if (!_app || !_app.audioPlayer) return

  const state = getState()
  const currentSong = state.currentSong

  // 判断是否当前歌曲
  const isCurrentSong = currentSong && (
    currentSong.id === songId ||
    currentSong._id === songId
  )

  if (isCurrentSong) {
    // 切换播放/暂停
    if (state.isPlaying) {
      _app.audioPlayer.pause()
    } else {
      _app.audioPlayer.resume()
    }
  } else {
    // 找歌曲并播放
    const song = state.songs.find(s => s.id === songId || s._id === songId)
    if (!song) {
      _app.showToast('找不到该歌曲', 'error')
      return
    }

    if (!song.audioUrl) {
      _app.showToast('该歌曲暂无音频', 'warning')
      return
    }

    // 先同步 Store 状态，确保播放页渲染时 currentSong 已就绪
    setState('currentSong', song)
    setState('isPlaying', true)

    _app.audioPlayer.playSong(song)
    _app.showToast('正在播放: ' + (song.title || '未知歌曲'), 'info')
  }
}

// ============================================================
//  工具函数
// ============================================================

function _escapeHTML(str) {
  if (!str) return ''
  if (typeof str !== 'string') str = String(str)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
