/**
 * 智曲AI Web — Play / 播放页面
 *
 * 全屏音乐播放器 — Spotify / Apple Music 品质
 * 功能：渐变背景、大封面+脉冲动画、歌曲信息、交互式进度条、
 *       播放控制（随机/上一首/播放暂停/下一首/循环）、
 *       额外操作（歌词/下载/分享）、歌词面板（逐字高亮+自动滚动）、
 *       空状态
 */

import { resolveCoverColors } from '../store.js'
import { AudioPlayer } from '../audio.js'
import { icon } from '../app.js'

// ============================================================
//  模块内部状态
// ============================================================

let _container = null
let _state = null
let _app = null

// AudioPlayer 事件处理器引用（用于 unmount 解绑）
let _onTimeUpdate = null
let _onPlay = null
let _onPause = null
let _onEnded = null
let _onSongChange = null
let _onError = null
let _onWaiting = null
let _onCanPlay = null

// 歌词面板状态
let _lyricsOpen = false

// 歌词用户滚动暂停自动滚动
let _userScrolling = false
let _userScrollTimer = null

// 歌词 rAF
let _lyricsRafId = null

// 进度条拖拽
let _isDragging = false

// 歌曲切换动画锁
let _songChangeAnim = false

// ============================================================
//  render() — 返回 HTML 字符串
// ============================================================

export function render(state) {
  _state = state
  const song = state.currentSong

  if (!song) {
    return _renderEmptyState()
  }

  const colors = resolveCoverColors(song.coverGradient, song.coverGradientEnd)
  const firstChar = (song.title || '?')[0]

  return /* html */ `
    <div class="player-page"
         style="--player-bg-start: ${colors.start}; --player-bg-end: ${colors.end};"
         data-song-id="${song.id || ''}">

      <!-- 渐变背景层 -->
      <div class="player-gradient-bg"></div>

      <!-- 背景模糊封面 -->
      <div class="player-bg-blur"></div>

      <!-- 内容主体 -->
      <div class="player-content">

        <!-- 顶部栏：返回 + 标题 -->
        <div class="player-top-bar">
          <button class="player-back-btn" id="player-back-btn" aria-label="返回">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
          <div class="player-top-title">正在播放</div>
          <div class="player-top-spacer"></div>
        </div>

        <!-- 封面区域 -->
        <div class="player-cover-area">
          <div class="player-cover-large ${state.isPlaying ? 'is-playing' : ''}" id="player-cover">
            ${song.coverUrl
              ? `<img src="${song.coverUrl}" alt="${song.title}" loading="lazy"/>`
              : `<div class="player-cover-fallback">
                   <span class="player-cover-char">${firstChar}</span>
                 </div>`
            }
            <!-- 脉冲光环 -->
            <div class="player-cover-pulse ${state.isPlaying ? 'active' : ''}"></div>
          </div>
        </div>

        <!-- 歌曲信息 -->
        <div class="player-info" id="player-info">
          <h1 class="player-song-title" id="player-song-title">${song.title || '未知歌曲'}</h1>
          <p class="player-song-artist" id="player-song-artist">${song.artist || song.genreName || '智曲AI'}</p>
          ${song.genreName ? `<span class="player-song-genre">${icon('musicNote')} ${song.genreName}</span>` : ''}
        </div>

        <!-- 进度条 -->
        <div class="player-progress-area" id="player-progress-area">
          <div class="player-progress-bar" id="player-progress-bar">
            <div class="player-progress-buffered" id="player-progress-buffered"></div>
            <div class="player-progress-fill" id="player-progress-fill"></div>
            <div class="player-progress-thumb" id="player-progress-thumb"></div>
          </div>
          <div class="player-progress-times">
            <span class="player-time-current" id="player-time-current">0:00</span>
            <span class="player-time-duration" id="player-time-duration">0:00</span>
          </div>
        </div>

        <!-- 主控制按钮 -->
        <div class="player-controls-area">
          <button class="player-ctrl-btn"
                  id="player-shuffle-btn"
                  aria-label="随机播放"
                  title="随机播放">
            ${icon('shuffle')}
          </button>
          <button class="player-ctrl-btn" id="player-prev-btn" aria-label="上一首" title="上一首">
            ${icon('skipBackward')}
          </button>
          <button class="player-play-btn" id="player-play-btn" aria-label="播放">
            ${state.isPlaying ? icon('pause') : icon('play')}
          </button>
          <button class="player-ctrl-btn" id="player-next-btn" aria-label="下一首" title="下一首">
            ${icon('skipForward')}
          </button>
          <button class="player-ctrl-btn" id="player-loop-btn" aria-label="循环模式" title="循环模式">
            ${icon('loop')}
          </button>
        </div>

        <!-- 额外操作 -->
        <div class="player-extra-actions">
          <button class="player-action-btn ${_lyricsOpen ? 'active' : ''}" id="player-lyrics-btn" aria-label="歌词" title="歌词">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 6h16M4 10h12M4 14h14M4 18h8"/>
            </svg>
          </button>
          <button class="player-action-btn" id="player-download-btn" aria-label="下载" title="下载">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
          </button>
          <button class="player-action-btn" id="player-share-btn" aria-label="分享" title="分享">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="18" cy="5" r="3"/>
              <circle cx="6" cy="12" r="3"/>
              <circle cx="18" cy="19" r="3"/>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
            </svg>
          </button>
        </div>

        <!-- 歌词面板 -->
        <div class="player-lyrics-panel ${_lyricsOpen ? 'open' : ''}" id="player-lyrics-panel">
          <div class="player-lyrics-header">
            <span class="player-lyrics-title">歌词</span>
            <button class="player-lyrics-close" id="player-lyrics-close" aria-label="关闭歌词">
              ${icon('close')}
            </button>
          </div>
          <div class="player-lyrics-scroll" id="player-lyrics-scroll">
            <div class="player-lyrics-body" id="player-lyrics-body">
              <div class="player-lyrics-placeholder">暂无歌词</div>
            </div>
          </div>
        </div>

      </div><!-- /player-content -->
    </div><!-- /player-page -->
  `
}

// ============================================================
//  空状态
// ============================================================

function _renderEmptyState() {
  const hasSongs = _state.songs && _state.songs.length > 0
  return /* html */ `
    <div class="player-page player-empty-state">
      <div class="player-gradient-bg" style="--player-bg-start: #8E8E93; --player-bg-end: #636366;"></div>
      <div class="player-content player-empty-content">
        <div class="player-empty-icon">
          ${icon('headphones')}
        </div>
        <h2 class="player-empty-title">还没有播放中的歌曲</h2>
        <p class="player-empty-desc">${hasSongs ? '从你的手稿中选择一首歌开始聆听' : '创作你的第一首 AI 音乐吧'}</p>
        <div style="display:flex;gap:var(--space-3);justify-content:center;flex-wrap:wrap;">
          <button class="player-empty-btn" id="player-empty-go-btn">${hasSongs ? '去手稿库' : '去发现音乐'}</button>
          ${hasSongs ? '<button class="player-empty-btn" id="player-empty-create-btn" style="background:transparent;border:1px solid rgba(255,255,255,0.3);color:rgba(255,255,255,0.8);">创作新歌</button>' : ''}
        </div>
      </div>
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

  const ap = app.audioPlayer
  if (!ap) return

  // --- AudioPlayer 事件绑定 ---

  _onTimeUpdate = (detail) => {
    _updateProgress(ap)
    _updateLyricHighlight(ap)
  }

  _onPlay = () => {
    _setPlayingState(true)
  }

  _onPause = () => {
    _setPlayingState(false)
  }

  _onEnded = () => {
    _setPlayingState(false)
  }

  _onSongChange = (detail) => {
    _handleSongChange(detail.song)
  }

  _onError = (detail) => {
    if (app.showToast) {
      app.showToast(detail.message || '播放出错', 'error')
    }
  }

  _onWaiting = () => {
    const playBtn = container.querySelector('#player-play-btn')
    if (playBtn) playBtn.classList.add('loading')
  }

  _onCanPlay = () => {
    const playBtn = container.querySelector('#player-play-btn')
    if (playBtn) playBtn.classList.remove('loading')
  }

  ap.on('timeupdate', _onTimeUpdate)
  ap.on('play', _onPlay)
  ap.on('pause', _onPause)
  ap.on('ended', _onEnded)
  ap.on('songchange', _onSongChange)
  ap.on('error', _onError)
  ap.on('waiting', _onWaiting)
  ap.on('canplay', _onCanPlay)

  // --- 控制按钮 ---

  _bindControl('player-play-btn', () => {
    if (ap.isPlaying) {
      ap.pause()
    } else {
      ap.resume()
    }
  })

  _bindControl('player-prev-btn', () => ap.skipPrev())
  _bindControl('player-next-btn', () => ap.skipNext())

  _bindControl('player-shuffle-btn', () => {
    const current = ap.getShuffle()
    ap.setShuffle(!current)
    _updateShuffleState(!current)
    if (app.showToast) {
      app.showToast(!current ? '随机播放已开启' : '随机播放已关闭', 'info')
    }
  })

  _bindControl('player-loop-btn', () => {
    const modes = ['list', 'single', 'order']
    const current = ap.getLoopMode()
    const nextIdx = (modes.indexOf(current) + 1) % modes.length
    const next = modes[nextIdx]
    ap.setLoopMode(next)
    _updateLoopState(next)
    const labels = { list: '列表循环', single: '单曲循环', order: '顺序播放' }
    if (app.showToast) {
      app.showToast(labels[next] || next, 'info')
    }
  })

  // --- 返回按钮 ---
  _bindControl('player-back-btn', () => {
    app.navigate('home')
  })

  // --- 进度条交互 ---
  _setupProgressBar(ap)

  // --- 额外操作按钮 ---
  _bindControl('player-lyrics-btn', () => {
    _lyricsOpen = !_lyricsOpen
    _updateLyricsPanel()
  })

  _bindControl('player-lyrics-close', () => {
    _lyricsOpen = false
    _updateLyricsPanel()
  })

  _bindControl('player-download-btn', () => {
    const song = ap.currentSong
    if (song && song.audioUrl) {
      const a = document.createElement('a')
      a.href = song.audioUrl
      a.download = `${song.title || 'music'}.mp3`
      a.target = '_blank'
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      if (app.showToast) app.showToast('开始下载', 'success')
    } else {
      if (app.showToast) app.showToast('暂无可下载的音频', 'warning')
    }
  })

  _bindControl('player-share-btn', () => {
    const song = ap.currentSong
    if (song && navigator.share) {
      navigator.share({
        title: song.title,
        text: `听一下这首 "${song.title}" — 由智曲AI创作`,
        url: window.location.href
      }).catch(() => {})
    } else if (song) {
      // Fallback: 复制到剪贴板
      const text = `听一下这首 "${song.title}" — 由智曲AI创作`
      navigator.clipboard.writeText(text).then(() => {
        if (app.showToast) app.showToast('已复制到剪贴板', 'success')
      }).catch(() => {
        if (app.showToast) app.showToast('分享失败', 'error')
      })
    } else {
      if (app.showToast) app.showToast('暂无可分享的内容', 'warning')
    }
  })

  // --- 空状态按钮 ---
  _bindControl('player-empty-go-btn', () => {
    const hasSongs = state.songs && state.songs.length > 0
    app.navigate(hasSongs ? 'library' : 'home')
  })

  _bindControl('player-empty-create-btn', () => {
    app.navigate('create')
  })

  // --- 歌词面板滚动监听 ---
  const lyricsScroll = container.querySelector('#player-lyrics-scroll')
  if (lyricsScroll) {
    lyricsScroll.addEventListener('scroll', _onLyricsScroll, { passive: true })
  }

  // --- 歌词行点击跳转 ---
  const lyricsBody = container.querySelector('#player-lyrics-body')
  if (lyricsBody) {
    lyricsBody.addEventListener('click', (e) => {
      const line = e.target.closest('.player-lyric-line')
      if (!line) return
      const start = parseFloat(line.getAttribute('data-start'))
      if (!isNaN(start) && start >= 0) {
        ap.seekTo(start)
        if (!ap.isPlaying) ap.resume()
      }
    })
  }

  // --- 初始化 UI 状态 ---
  _initUI(ap)

  // --- 启动歌词 rAF ---
  _startLyricsRaf(ap)
}

// ============================================================
//  unmount() — 清理所有事件监听器和定时器
// ============================================================

export function unmount() {
  const ap = _app?.audioPlayer
  if (ap) {
    if (_onTimeUpdate) ap.off('timeupdate', _onTimeUpdate)
    if (_onPlay) ap.off('play', _onPlay)
    if (_onPause) ap.off('pause', _onPause)
    if (_onEnded) ap.off('ended', _onEnded)
    if (_onSongChange) ap.off('songchange', _onSongChange)
    if (_onError) ap.off('error', _onError)
    if (_onWaiting) ap.off('waiting', _onWaiting)
    if (_onCanPlay) ap.off('canplay', _onCanPlay)
  }

  // 停止歌词 rAF
  if (_lyricsRafId) {
    cancelAnimationFrame(_lyricsRafId)
    _lyricsRafId = null
  }

  // 清除滚动暂停定时器
  if (_userScrollTimer) {
    clearTimeout(_userScrollTimer)
    _userScrollTimer = null
  }

  // 移除全局事件
  document.removeEventListener('mousemove', _onProgressDrag)
  document.removeEventListener('mouseup', _onProgressDragEnd)

  _container = null
  _state = null
  _app = null
  _isDragging = false
  _userScrolling = false
  _lyricsOpen = false
  _songChangeAnim = false
}

// ============================================================
//  内部：控制按钮绑定辅助
// ============================================================

function _bindControl(id, handler) {
  if (!_container) return
  const btn = _container.querySelector(`#${id}`)
  if (btn) {
    btn.addEventListener('click', handler)
  }
}

// ============================================================
//  内部：初始化 UI
// ============================================================

function _initUI(ap) {
  if (!_container) return

  // 如果 AudioPlayer 有正在播放的歌曲，主动同步歌曲 UI
  const currentSong = ap.currentSong
  if (currentSong) {
    _updateSongUI(currentSong)
  }

  // 播放/暂停按钮状态
  _setPlayingState(ap.isPlaying)

  // 进度条
  _updateProgress(ap)

  // 随机 / 循环状态
  _updateShuffleState(ap.getShuffle())
  _updateLoopState(ap.getLoopMode())

  // 歌词面板 — 如果歌曲有歌词，自动打开歌词面板
  const currentSong = ap.currentSong || _state?.currentSong
  if (currentSong && currentSong.rawLyrics && currentSong.rawLyrics.trim()) {
    _lyricsOpen = true
  }
  _updateLyricsPanel()

  // 更新歌词按钮状态
  const lyricsBtn = _container.querySelector('#player-lyrics-btn')
  if (lyricsBtn) {
    lyricsBtn.classList.toggle('active', _lyricsOpen)
  }

  // 封面脉冲
  const cover = _container.querySelector('#player-cover')
  if (cover) {
    cover.classList.toggle('is-playing', ap.isPlaying)
  }

  const pulse = _container.querySelector('.player-cover-pulse')
  if (pulse) {
    pulse.classList.toggle('active', ap.isPlaying)
  }

  // 渲染歌词
  _renderLyrics(ap)
}

// ============================================================
//  内部：播放/暂停 UI 更新
// ============================================================

function _setPlayingState(isPlaying) {
  if (!_container) return

  const playBtn = _container.querySelector('#player-play-btn')
  if (playBtn) {
    playBtn.innerHTML = isPlaying ? icon('pause') : icon('play')
    playBtn.setAttribute('aria-label', isPlaying ? '暂停' : '播放')
  }

  const cover = _container.querySelector('#player-cover')
  if (cover) {
    cover.classList.toggle('is-playing', isPlaying)
  }

  const pulse = _container.querySelector('.player-cover-pulse')
  if (pulse) {
    pulse.classList.toggle('active', isPlaying)
  }
}

// ============================================================
//  内部：进度条更新
// ============================================================

function _updateProgress(ap) {
  if (!_container || _isDragging) return

  const fill = _container.querySelector('#player-progress-fill')
  const thumb = _container.querySelector('#player-progress-thumb')
  const currentEl = _container.querySelector('#player-time-current')
  const durationEl = _container.querySelector('#player-time-duration')
  const buffered = _container.querySelector('#player-progress-buffered')

  const percent = ap.progressPercent || 0
  const current = ap.currentTime
  const duration = ap.duration

  if (fill) fill.style.width = `${percent}%`
  if (thumb) thumb.style.left = `${percent}%`
  if (currentEl) currentEl.textContent = AudioPlayer.formatTime(current)
  if (durationEl) durationEl.textContent = AudioPlayer.formatTime(duration)
  if (buffered) buffered.style.width = `${ap.buffered || 0}%`
}

// ============================================================
//  内部：进度条交互（点击跳转 + 拖拽）
// ============================================================

function _setupProgressBar(ap) {
  const bar = _container?.querySelector('#player-progress-bar')
  if (!bar) return

  bar.addEventListener('mousedown', (e) => {
    _isDragging = true
    _seekFromMouseEvent(e, ap)
    document.addEventListener('mousemove', _onProgressDrag)
    document.addEventListener('mouseup', _onProgressDragEnd)
  })

  // 触摸支持
  bar.addEventListener('touchstart', (e) => {
    _isDragging = true
    _seekFromTouchEvent(e, ap)
    document.addEventListener('touchmove', _onProgressDragTouch, { passive: false })
    document.addEventListener('touchend', _onProgressDragEndTouch)
  }, { passive: true })

  // 悬停放大效果
  bar.addEventListener('mouseenter', () => {
    bar.classList.add('hover')
  })
  bar.addEventListener('mouseleave', () => {
    bar.classList.remove('hover')
  })
}

function _onProgressDrag(e) {
  if (!_isDragging || !_app?.audioPlayer) return
  _seekFromMouseEvent(e, _app.audioPlayer)
}

function _onProgressDragEnd(e) {
  if (!_isDragging) return
  _isDragging = false
  _seekFromMouseEvent(e, _app.audioPlayer)
  document.removeEventListener('mousemove', _onProgressDrag)
  document.removeEventListener('mouseup', _onProgressDragEnd)
}

function _onProgressDragTouch(e) {
  if (!_isDragging || !_app?.audioPlayer) return
  e.preventDefault()
  _seekFromTouchEvent(e, _app.audioPlayer)
}

function _onProgressDragEndTouch(e) {
  if (!_isDragging) return
  _isDragging = false
  document.removeEventListener('touchmove', _onProgressDragTouch)
  document.removeEventListener('touchend', _onProgressDragEndTouch)
}

function _seekFromMouseEvent(e, ap) {
  const bar = _container?.querySelector('#player-progress-bar')
  if (!bar) return
  const rect = bar.getBoundingClientRect()
  const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
  const percent = x / rect.width
  ap.seekTo(percent * (ap.duration || 0))
  _updateProgressVisual(percent * 100)
}

function _seekFromTouchEvent(e, ap) {
  const bar = _container?.querySelector('#player-progress-bar')
  if (!bar || !e.touches[0]) return
  const rect = bar.getBoundingClientRect()
  const x = Math.max(0, Math.min(e.touches[0].clientX - rect.left, rect.width))
  const percent = x / rect.width
  ap.seekTo(percent * (ap.duration || 0))
  _updateProgressVisual(percent * 100)
}

function _updateProgressVisual(percent) {
  if (!_container) return
  const fill = _container.querySelector('#player-progress-fill')
  const thumb = _container.querySelector('#player-progress-thumb')
  if (fill) fill.style.width = `${percent}%`
  if (thumb) thumb.style.left = `${percent}%`
}

// ============================================================
//  内部：随机/循环 UI 状态
// ============================================================

function _updateShuffleState(isShuffle) {
  if (!_container) return
  const btn = _container.querySelector('#player-shuffle-btn')
  if (btn) {
    btn.classList.toggle('active', !!isShuffle)
  }
}

function _updateLoopState(mode) {
  if (!_container) return
  const btn = _container.querySelector('#player-loop-btn')
  if (!btn) return

  btn.classList.remove('mode-list', 'mode-single', 'mode-order')
  btn.classList.add(`mode-${mode}`)

  // 单曲循环显示 "1" 标记
  const existingBadge = btn.querySelector('.loop-badge')
  if (existingBadge) existingBadge.remove()

  if (mode === 'single') {
    const badge = document.createElement('span')
    badge.className = 'loop-badge'
    badge.textContent = '1'
    btn.appendChild(badge)
  }
}

// ============================================================
//  内部：歌曲切换处理
// ============================================================

function _handleSongChange(song) {
  if (!_container || !song) return

  // 避免重复处理
  if (_songChangeAnim) return
  _songChangeAnim = true

  const page = _container.querySelector('.player-page')
  if (page) {
    // 淡出淡入切换动画
    page.classList.add('song-changing')
    setTimeout(() => {
      // 更新歌曲相关 DOM
      _updateSongUI(song)
      page.classList.remove('song-changing')
      _songChangeAnim = false
    }, 200)
  } else {
    _updateSongUI(song)
    _songChangeAnim = false
  }

  // 重新渲染歌词
  if (_app?.audioPlayer) {
    _renderLyrics(_app.audioPlayer)
  }
}

function _updateSongUI(song) {
  if (!_container) return

  const colors = resolveCoverColors(song.coverGradient, song.coverGradientEnd)
  const firstChar = (song.title || '?')[0]

  // 更新 CSS 变量（渐变背景）
  const page = _container.querySelector('.player-page')
  if (page) {
    page.style.setProperty('--player-bg-start', colors.start)
    page.style.setProperty('--player-bg-end', colors.end)
  }

  // 更新封面
  const cover = _container.querySelector('#player-cover')
  if (cover) {
    const isPlaying = _app?.audioPlayer?.isPlaying || false
    cover.className = `player-cover-large ${isPlaying ? 'is-playing' : ''}`
    if (song.coverUrl) {
      cover.innerHTML = `
        <img src="${song.coverUrl}" alt="${song.title}" loading="lazy"/>
        <div class="player-cover-pulse ${isPlaying ? 'active' : ''}"></div>
      `
    } else {
      cover.innerHTML = `
        <div class="player-cover-fallback">
          <span class="player-cover-char">${firstChar}</span>
        </div>
        <div class="player-cover-pulse ${isPlaying ? 'active' : ''}"></div>
      `
    }
  }

  // 更新歌曲信息
  const titleEl = _container.querySelector('#player-song-title')
  if (titleEl) titleEl.textContent = song.title || '未知歌曲'

  const artistEl = _container.querySelector('#player-song-artist')
  if (artistEl) artistEl.textContent = song.artist || song.genreName || '智曲AI'

  const infoEl = _container.querySelector('#player-info')
  if (infoEl) {
    const genreEl = infoEl.querySelector('.player-song-genre')
    if (genreEl && song.genreName) {
      genreEl.innerHTML = `${icon('musicNote')} ${song.genreName}`
    }
  }
}

// ============================================================
//  内部：歌词面板
// ============================================================

function _updateLyricsPanel() {
  if (!_container) return

  // 优先从 container 查找，回退到全局查找（防止面板 DOM 还未挂载到 container 的情况）
  const panel = _container.querySelector('#player-lyrics-panel') || document.getElementById('player-lyrics-panel')
  const btn = _container.querySelector('#player-lyrics-btn') || document.getElementById('player-lyrics-btn')

  if (panel) {
    panel.classList.toggle('open', _lyricsOpen)
  }

  if (btn) {
    btn.classList.toggle('active', _lyricsOpen)
  }

  // 打开时重新渲染歌词
  if (_lyricsOpen && _app?.audioPlayer) {
    _renderLyrics(_app.audioPlayer)
  }
}

function _renderLyrics(ap) {
  if (!_container) return

  const body = _container.querySelector('#player-lyrics-body')
  if (!body) return

  const lyrics = ap.getLyrics()

  if (!lyrics || !lyrics.length) {
    body.innerHTML = '<div class="player-lyrics-placeholder">暂无歌词</div>'
    return
  }

  // 构建歌词 HTML
  let html = ''
  for (const line of lyrics) {
    if (line.isSection) {
      html += `<div class="player-lyric-section" data-section="${line.sectionType || ''}">${line.text}</div>`
    } else {
      html += `<div class="player-lyric-line" data-lyric-index="${line.index}" data-start="${line.startTime}" data-end="${line.endTime}">
        <span class="lyric-sung"></span><span class="lyric-unsung">${line.text}</span>
      </div>`
    }
  }

  body.innerHTML = html
}

// ============================================================
//  内部：歌词逐字高亮更新
// ============================================================

function _updateLyricHighlight(ap) {
  if (!_container || !_lyricsOpen) return

  const current = ap.getCurrentLyric()
  if (!current || current.index < 0) return

  const body = _container.querySelector('#player-lyrics-body')
  if (!body) return

  // 移除所有 active 行
  const allLines = body.querySelectorAll('.player-lyric-line')
  for (const line of allLines) {
    line.classList.remove('active', 'past')
  }

  // 标记当前行
  const activeLine = body.querySelector(`[data-lyric-index="${current.index}"]`)
  if (activeLine) {
    activeLine.classList.add('active')

    // 标记之前的行
    const idx = current.index
    for (const line of allLines) {
      const lineIdx = parseInt(line.getAttribute('data-lyric-index'), 10)
      if (lineIdx < idx) {
        line.classList.add('past')
      }
    }

    // 逐字高亮
    const sungSpan = activeLine.querySelector('.lyric-sung')
    const unsungSpan = activeLine.querySelector('.lyric-unsung')
    if (sungSpan && unsungSpan) {
      sungSpan.textContent = current.sungText
      unsungSpan.textContent = current.unsungText
    }

    // 自动滚动
    if (!_userScrolling) {
      _scrollLyricToActive(activeLine)
    }
  }
}

// ============================================================
//  内部：歌词自动滚动
// ============================================================

function _scrollLyricToActive(activeLine) {
  const scrollEl = _container?.querySelector('#player-lyrics-scroll')
  if (!scrollEl || !activeLine) return

  const scrollRect = scrollEl.getBoundingClientRect()
  const lineRect = activeLine.getBoundingClientRect()

  // 将当前行滚动到可视区域中央
  const targetScrollTop = scrollEl.scrollTop
    + (lineRect.top - scrollRect.top)
    - (scrollRect.height / 2)
    + (lineRect.height / 2)

  scrollEl.scrollTo({
    top: targetScrollTop,
    behavior: 'smooth'
  })
}

// ============================================================
//  内部：歌词用户滚动检测
// ============================================================

function _onLyricsScroll() {
  // 用户手动滚动时暂停自动滚动 3 秒
  _userScrolling = true

  if (_userScrollTimer) {
    clearTimeout(_userScrollTimer)
  }

  _userScrollTimer = setTimeout(() => {
    _userScrolling = false
    _userScrollTimer = null
  }, 3000)
}

// ============================================================
//  内部：歌词 rAF 循环（每 250ms 更新歌词高亮）
// ============================================================

let _lastLyricUpdate = 0
const LYRIC_UPDATE_INTERVAL = 250

function _startLyricsRaf(ap) {
  function tick(timestamp) {
    if (!_container) return

    if (timestamp - _lastLyricUpdate >= LYRIC_UPDATE_INTERVAL) {
      _lastLyricUpdate = timestamp
      _updateLyricHighlight(ap)
    }

    _lyricsRafId = requestAnimationFrame(tick)
  }

  _lyricsRafId = requestAnimationFrame(tick)
}
