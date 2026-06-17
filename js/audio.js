/**
 * 智曲AI Web — 全功能音频播放器
 * 基于 HTML5 Audio API，支持歌词同步(v4 Adaptive)、循环/随机、事件系统
 */

import { parseLyricSections, getCachedAudioUrl } from './store.js'

// ============================================================
//  常量
// ============================================================

const LOOP_MODES = ['list', 'single', 'order']

// 段落密度系数（越小 = 分配时间越少）
const DENSITY = {
  chorus: 0.75,
  verse: 1.25,
  bridge: 1.0,
  interlude: 1.5,
  prelude: 1.5,
  outro: 1.5
}

// 前奏 / 尾奏 / 段间过渡时长占比
const PRELUDE_RATIO = 0.10
const OUTRO_RATIO = 0.08
const SECTION_GAP = 0.8   // 秒

// 漂移修正参数
const DRIFT_SAMPLE_INTERVAL = 6   // 秒
const DRIFT_EMA_ALPHA = 0.25
const DRIFT_MIN_SAMPLES = 4
const DRIFT_THRESHOLD = 1.5       // 行数
const DRIFT_FACTOR_MIN = 0.75
const DRIFT_FACTOR_MAX = 1.25
const DRIFT_GLOBAL_SCALE_LIMIT = 0.82

// ============================================================
//  AudioPlayer
// ============================================================

export class AudioPlayer {

  constructor() {
    // --- HTMLAudioElement (单例复用) ---
    this._audio = new Audio()
    this._audio.preload = 'auto'

    // --- 播放列表 & 导航 ---
    this._playlist = []         // 歌曲列表（引用 store.songs）
    this._currentIndex = -1

    // --- 循环 / 随机 ---
    this._loopMode = 'list'
    this._shuffle = false
    this._shuffleOrder = []     // 随机播放顺序

    // --- 歌词 ---
    this._lyricLines = []       // { text, startTime, endTime, sectionType, isSection }
    this._lyricSections = []

    // --- 漂移修正 ---
    this._driftSamples = []
    this._driftEMA = 0
    this._driftFactor = 1.0
    this._lastDriftSampleTime = 0

    // --- rAF 时间更新 ---
    this._rafId = null
    this._isPlayingInternal = false

    // --- 事件系统 ---
    this._events = {}

    // --- 绑定 audio 事件 ---
    this._bindAudioEvents()
  }

  // ============================================================
  //  播放控制
  // ============================================================

  /**
   * 加载并播放一首歌。song 对象需含 audioUrl 字段。
   * 如果远程 URL 失效（如 MiniMax 24h 过期），自动回退到 IndexedDB 缓存。
   */
  playSong(song) {
    if (!song || !song.audioUrl) {
      this._emit('error', { code: 'NO_URL', message: '歌曲缺少音频地址' })
      return
    }

    const tryPlay = (url) => {
      this._audio.src = url
      this._audio.load()
      this._currentIndex = this._playlist.findIndex(s => s.id === song.id)

      this._audio.play()
        .then(() => {
          this._isPlayingInternal = true
          this._startRAF()
          this._emit('play', { song })
          this._emit('songchange', { song })
        })
        .catch(async (err) => {
          // 如果远程 URL 播放失败且有歌曲 ID，尝试 IndexedDB 缓存
          if (song.id && url === song.audioUrl) {
            try {
              const cachedUrl = await getCachedAudioUrl(song.id)
              if (cachedUrl && cachedUrl !== url) {
                tryPlay(cachedUrl)
                return
              }
            } catch {}
          }
          this._emit('error', { code: 'PLAY_FAILED', message: err.message || '音频地址可能已过期，请重新生成歌曲' })
        })

      this._loadLyricsInternal(song)
      this._resetDrift()
    }

    tryPlay(song.audioUrl)
  }

  pause() {
    if (!this._isPlayingInternal) return
    this._audio.pause()
    this._isPlayingInternal = false
    this._stopRAF()
    this._emit('pause')
  }

  resume() {
    if (this._isPlayingInternal) return
    if (!this._audio.src) return

    this._audio.play()
      .then(() => {
        this._isPlayingInternal = true
        this._startRAF()
        this._emit('play', { song: this._currentSongRef })
      })
      .catch(err => {
        this._emit('error', { code: 'RESUME_FAILED', message: err.message })
      })
  }

  stop() {
    this._audio.pause()
    this._audio.currentTime = 0
    this._audio.src = ''
    this._isPlayingInternal = false
    this._stopRAF()
    this._resetDrift()
    this._emit('stop')
  }

  seekTo(timeInSeconds) {
    if (!this._audio.src) return
    const clamped = Math.max(0, Math.min(timeInSeconds, this._audio.duration || 0))
    this._audio.currentTime = clamped
    this._emit('timeupdate', { currentTime: clamped, duration: this._audio.duration })
  }

  setVolume(volume) {
    this._audio.volume = Math.max(0, Math.min(1, volume))
  }

  // ============================================================
  //  导航
  // ============================================================

  skipNext() {
    const next = this._getNextIndex()
    if (next === -1) {
      this.stop()
      return
    }
    this.playSong(this._playlist[next])
  }

  skipPrev() {
    // 如果当前播放 > 3s，重播当前歌曲
    if (this._audio.currentTime > 3) {
      this.seekTo(0)
      if (!this._isPlayingInternal) this.resume()
      return
    }
    const prev = this._getPrevIndex()
    if (prev === -1) {
      this.seekTo(0)
      return
    }
    this.playSong(this._playlist[prev])
  }

  // ============================================================
  //  状态 getters
  // ============================================================

  get isPlaying() { return this._isPlayingInternal }
  get currentTime() { return this._audio.currentTime || 0 }
  get duration() { return this._audio.duration || 0 }
  get progressPercent() {
    const d = this._audio.duration
    if (!d || d <= 0) return 0
    return (this._audio.currentTime / d) * 100
  }
  get currentSong() { return this._currentIndex >= 0 ? this._playlist[this._currentIndex] : null }
  get buffered() {
    if (!this._audio.buffered.length) return 0
    const d = this._audio.duration
    if (!d) return 0
    const end = this._audio.buffered.end(this._audio.buffered.length - 1)
    return (end / d) * 100
  }

  // ============================================================
  //  循环 / 随机
  // ============================================================

  setLoopMode(mode) {
    if (!LOOP_MODES.includes(mode)) return
    this._loopMode = mode
    this._rebuildShuffleOrder()
  }

  getLoopMode() { return this._loopMode }

  setShuffle(enabled) {
    this._shuffle = !!enabled
    this._rebuildShuffleOrder()
  }

  getShuffle() { return this._shuffle }

  // ============================================================
  //  播放列表绑定
  // ============================================================

  /**
   * 设置播放列表（通常从 store.songs 引用）
   */
  setPlaylist(songs) {
    this._playlist = songs || []
    this._rebuildShuffleOrder()
  }

  // ============================================================
  //  歌词
  // ============================================================

  loadLyrics(song) {
    this._loadLyricsInternal(song)
  }

  getCurrentLyric() {
    if (!this._lyricLines.length) return null

    const time = this._audio.currentTime
    const correctedTime = time * this._driftFactor
    let idx = -1

    for (let i = 0; i < this._lyricLines.length; i++) {
      const line = this._lyricLines[i]
      if (line.isSection) continue
      if (correctedTime >= line.startTime && correctedTime < line.endTime) {
        idx = i
        break
      }
    }

    if (idx === -1) {
      // 在前奏间隙 或 尾奏后
      if (correctedTime < this._lyricLines[0]?.startTime) {
        return { index: -1, text: '', sungText: '', unsungText: '', progress: 0 }
      }
      // 找最后一行歌词
      for (let i = this._lyricLines.length - 1; i >= 0; i--) {
        if (!this._lyricLines[i].isSection) {
          return {
            index: i,
            text: this._lyricLines[i].text,
            sungText: this._lyricLines[i].text,
            unsungText: '',
            progress: 1
          }
        }
      }
      return null
    }

    const line = this._lyricLines[idx]
    const lineDuration = line.endTime - line.startTime
    const elapsed = correctedTime - line.startTime
    const charProgress = lineDuration > 0 ? elapsed / lineDuration : 1

    const totalChars = line.text.length
    const sungCount = Math.round(charProgress * totalChars)
    const sungText = line.text.slice(0, sungCount)
    const unsungText = line.text.slice(sungCount)

    return {
      index: idx,
      text: line.text,
      sungText,
      unsungText,
      progress: charProgress
    }
  }

  getLyrics() {
    return this._lyricLines.map((line, i) => ({
      index: i,
      text: line.text,
      startTime: line.startTime,
      endTime: line.endTime,
      sectionType: line.sectionType,
      isSection: line.isSection
    }))
  }

  // ============================================================
  //  事件系统
  // ============================================================

  on(event, callback) {
    if (!this._events[event]) this._events[event] = new Set()
    this._events[event].add(callback)
  }

  off(event, callback) {
    if (this._events[event]) this._events[event].delete(callback)
  }

  _emit(event, detail = {}) {
    const cbs = this._events[event]
    if (!cbs) return
    for (const cb of cbs) {
      try { cb(detail) } catch (e) { console.error(`[AudioPlayer] 事件回调异常 (${event}):`, e) }
    }
  }

  destroy() {
    this.stop()
    this._clearLyricEventListeners()
    this._unbindAudioEvents()
    this._events = {}
    this._lyricLines = []
    this._lyricSections = []
    this._pendingLyricAssign = null
  }

  // ============================================================
  //  静态工具
  // ============================================================

  static formatTime(seconds) {
    if (!seconds || seconds <= 0) return '0:00'
    const s = Math.floor(Number(seconds))
    const mins = Math.floor(s / 60)
    const secs = s % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // ============================================================
  //  内部：Audio 元素事件绑定
  // ============================================================

  _bindAudioEvents() {
    this._onEnded = () => this._handleEnded()
    this._onTimeUpdate = () => {}  // 我们用 rAF 替代
    this._onError = (e) => this._handleAudioError(e)
    this._onWaiting = () => this._emit('waiting')
    this._onCanPlay = () => this._emit('canplay')

    this._audio.addEventListener('ended', this._onEnded)
    this._audio.addEventListener('error', this._onError)
    this._audio.addEventListener('waiting', this._onWaiting)
    this._audio.addEventListener('canplay', this._onCanPlay)
  }

  _unbindAudioEvents() {
    this._audio.removeEventListener('ended', this._onEnded)
    this._audio.removeEventListener('error', this._onError)
    this._audio.removeEventListener('waiting', this._onWaiting)
    this._audio.removeEventListener('canplay', this._onCanPlay)
  }

  _handleEnded() {
    this._isPlayingInternal = false
    this._stopRAF()
    this._emit('ended')

    // 自动推进下一曲
    if (this._loopMode === 'single') {
      this.seekTo(0)
      this._audio.play().then(() => {
        this._isPlayingInternal = true
        this._startRAF()
        this._emit('play', { song: this.currentSong })
      }).catch(() => {})
    } else if (this._loopMode === 'list') {
      this.skipNext()
    } else {
      // order 模式：播完即停
      // 但如果还有下一首，可以继续
      const next = this._getNextIndex()
      if (next !== -1 && next !== this._currentIndex) {
        // order 模式下，还有歌曲可播就播
        this.skipNext()
      }
    }
  }

  _handleAudioError(e) {
    const err = this._audio.error
    let code = 'UNKNOWN'
    let message = '音频播放出错'

    if (err) {
      switch (err.code) {
        case MediaError.MEDIA_ERR_ABORTED:
          code = 'ABORTED'; message = '播放被中断'; break
        case MediaError.MEDIA_ERR_NETWORK:
          code = 'NETWORK'; message = '网络错误，无法加载音频'; break
        case MediaError.MEDIA_ERR_DECODE:
          code = 'DECODE'; message = '音频解码失败'; break
        case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
          code = 'SRC_NOT_SUPPORTED'; message = '音频格式不支持或地址已过期'; break
      }
    }

    this._isPlayingInternal = false
    this._stopRAF()
    this._emit('error', { code, message, originalEvent: e })
  }

  // ============================================================
  //  内部：rAF 时间更新
  // ============================================================

  _startRAF() {
    if (this._rafId) return
    const tick = () => {
      if (!this._isPlayingInternal) {
        this._rafId = null
        return
      }

      const ct = this._audio.currentTime
      const d = this._audio.duration
      this._emit('timeupdate', { currentTime: ct, duration: d })

      // 漂移采样
      this._sampleDrift(ct)

      this._rafId = requestAnimationFrame(tick)
    }
    this._rafId = requestAnimationFrame(tick)
  }

  _stopRAF() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId)
      this._rafId = null
    }
  }

  // ============================================================
  //  内部：导航索引计算
  // ============================================================

  _getNextIndex() {
    if (!this._playlist.length) return -1

    if (this._shuffle) {
      const pos = this._shuffleOrder.indexOf(this._currentIndex)
      const nextPos = pos + 1
      if (nextPos < this._shuffleOrder.length) {
        return this._shuffleOrder[nextPos]
      }
      // 随机列表播完，重新洗牌
      this._rebuildShuffleOrder()
      return this._shuffleOrder[0]
    }

    const next = this._currentIndex + 1
    if (next < this._playlist.length) return next

    // list 模式循环到头部
    if (this._loopMode === 'list') return 0

    // order 模式播完最后就停
    return -1
  }

  _getPrevIndex() {
    if (!this._playlist.length) return -1

    if (this._shuffle) {
      const pos = this._shuffleOrder.indexOf(this._currentIndex)
      const prevPos = pos - 1
      if (prevPos >= 0) return this._shuffleOrder[prevPos]
      return -1
    }

    const prev = this._currentIndex - 1
    if (prev >= 0) return prev

    if (this._loopMode === 'list') return this._playlist.length - 1
    return -1
  }

  _rebuildShuffleOrder() {
    const indices = this._playlist.map((_, i) => i)
    // Fisher-Yates 洗牌
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[indices[i], indices[j]] = [indices[j], indices[i]]
    }
    // 把当前歌曲放首位（如果正在播放）
    if (this._currentIndex >= 0) {
      const curPos = indices.indexOf(this._currentIndex)
      if (curPos > 0) {
        ;[indices[0], indices[curPos]] = [indices[curPos], indices[0]]
      }
    }
    this._shuffleOrder = indices
  }

  // ============================================================
  //  内部：歌词解析 & 时间分配 (v4 Adaptive)
  // ============================================================

  _loadLyricsInternal(song) {
    this._lyricLines = []
    this._lyricSections = []
    this._resetDrift()

    // 清理上一次的歌词事件监听
    this._clearLyricEventListeners()
    this._pendingLyricAssign = null

    if (!song || !song.rawLyrics) return

    const { lines, sections } = parseLyricSections(song.rawLyrics)
    this._lyricSections = sections

    // 需要等待 duration 就绪才能分配时间
    const assign = () => {
      // 防止重复分配
      if (!this._pendingLyricAssign) return
      this._pendingLyricAssign = null
      this._clearLyricEventListeners()
      this._assignLyricTimes(lines, sections, this._audio.duration)
    }

    // 如果已有 duration（缓存中），立即分配
    if (this._audio.duration && isFinite(this._audio.duration) && this._audio.duration > 0) {
      assign()
    } else {
      this._pendingLyricAssign = { lines, sections, assign }

      // loadedmetadata 事件：音频元数据加载完成
      this._onLyricLoadedMetadata = () => {
        if (this._pendingLyricAssign && this._audio.duration && isFinite(this._audio.duration) && this._audio.duration > 0) {
          assign()
        }
      }

      // durationchange 事件：备用监听，处理 loadedmetadata 已触发或 duration 延迟可用的情况
      this._onLyricDurationChange = () => {
        if (this._pendingLyricAssign && this._audio.duration && isFinite(this._audio.duration) && this._audio.duration > 0) {
          assign()
        }
      }

      this._audio.addEventListener('loadedmetadata', this._onLyricLoadedMetadata, { once: true })
      this._audio.addEventListener('durationchange', this._onLyricDurationChange)
    }
  }

  /**
   * 清理歌词事件监听器
   */
  _clearLyricEventListeners() {
    if (this._onLyricLoadedMetadata) {
      this._audio.removeEventListener('loadedmetadata', this._onLyricLoadedMetadata)
      this._onLyricLoadedMetadata = null
    }
    if (this._onLyricDurationChange) {
      this._audio.removeEventListener('durationchange', this._onLyricDurationChange)
      this._onLyricDurationChange = null
    }
  }

  /**
   * 段落感知时间分配（核心算法）
   */
  _assignLyricTimes(lines, sections, duration) {
    if (!duration || duration <= 0 || !lines.length) {
      // 无 duration 时做等分兜底
      this._lyricLines = lines.map((line, i) => ({
        ...line,
        startTime: i * 4,
        endTime: (i + 1) * 4
      }))
      return
    }

    const totalDuration = duration

    // --- 1. 识别歌词行（排除段标记行） ---
    const lyricOnly = lines.filter(l => !l.isSection)
    if (!lyricOnly.length) {
      this._lyricLines = lines.map((line, i) => ({
        ...line,
        startTime: i * (totalDuration / lines.length),
        endTime: (i + 1) * (totalDuration / lines.length)
      }))
      return
    }

    // --- 2. 计算前奏 & 尾奏时长 ---
    const preludeTime = totalDuration * PRELUDE_RATIO
    const outroTime = totalDuration * OUTRO_RATIO

    // --- 3. 段落分组 & 密度 ---
    // 将歌词行按段落分组
    const groups = this._groupLinesBySection(lines, sections)

    let totalDensityWeight = 0
    let totalGapTime = 0

    for (const group of groups) {
      const density = DENSITY[group.sectionType] || 1.0
      const lyricCount = group.lyricLines.length
      totalDensityWeight += lyricCount * density
      if (group.lyricLines.length > 0) {
        totalGapTime += SECTION_GAP
      }
    }

    // 可用于歌词的时间
    const availableTime = totalDuration - preludeTime - outroTime - totalGapTime

    // --- 4. 按密度分配每行时长 ---
    let currentTime = preludeTime
    const resultLines = []

    for (const group of groups) {
      const density = DENSITY[group.sectionType] || 1.0
      const lyricCount = group.lyricLines.length

      if (lyricCount === 0) {
        // 纯段标记行（如间奏段标记本身），分配少量时间
        const sectionLine = group.sectionLine
        if (sectionLine) {
          resultLines.push({
            ...sectionLine,
            startTime: currentTime,
            endTime: currentTime + SECTION_GAP
          })
          currentTime += SECTION_GAP
        }
        continue
      }

      const groupTotalWeight = lyricCount * density
      const groupTime = (groupTotalWeight / totalDensityWeight) * availableTime

      // 段前间隙
      currentTime += SECTION_GAP

      const perLineTime = groupTime / lyricCount

      for (const lyricLine of group.lyricLines) {
        const start = currentTime
        const end = currentTime + perLineTime
        resultLines.push({
          ...lyricLine,
          startTime: start,
          endTime: end
        })
        currentTime = end
      }
    }

    // --- 5. 全局缩放修正 ---
    // 如果最后一行结束时间超过 duration 的 82%，需要缩放
    const lastLine = resultLines[resultLines.length - 1]
    if (lastLine && lastLine.endTime > totalDuration * DRIFT_GLOBAL_SCALE_LIMIT) {
      const scaleFactor = (totalDuration - outroTime) / lastLine.endTime
      for (const line of resultLines) {
        line.startTime *= scaleFactor
        line.endTime *= scaleFactor
      }
    }

    // --- 6. 尾奏段标记 ---
    // 查找尾奏段标记行（如果存在）
    const outroSectionLines = lines.filter(l => l.isSection && l.sectionType === 'outro')
    for (const sec of outroSectionLines) {
      resultLines.push({
        ...sec,
        startTime: totalDuration - outroTime,
        endTime: totalDuration
      })
    }

    this._lyricLines = resultLines
  }

  /**
   * 将歌词行按段落分组
   */
  _groupLinesBySection(lines, sections) {
    const groups = []

    let currentSectionType = 'verse' // 默认为主歌
    let currentSectionLine = null
    let currentLyricLines = []

    let sectionIndex = 0

    for (const line of lines) {
      if (line.isSection) {
        // 保存当前组
        if (currentLyricLines.length > 0 || currentSectionLine) {
          groups.push({
            sectionType: currentSectionType,
            sectionLine: currentSectionLine,
            lyricLines: currentLyricLines
          })
        }

        // 开始新段
        currentSectionType = line.sectionType || 'interlude'
        currentSectionLine = line
        currentLyricLines = []
        sectionIndex++
      } else {
        currentLyricLines.push(line)
      }
    }

    // 最后一组
    if (currentLyricLines.length > 0 || currentSectionLine) {
      groups.push({
        sectionType: currentSectionType,
        sectionLine: currentSectionLine,
        lyricLines: currentLyricLines
      })
    }

    // 如果没有段标记（整首歌无分段），整首歌作为一组
    if (groups.length === 0 && lines.length > 0) {
      groups.push({
        sectionType: 'verse',
        sectionLine: null,
        lyricLines: lines.filter(l => !l.isSection)
      })
    }

    return groups
  }

  // ============================================================
  //  内部：漂移修正 (v4 Adaptive Drift)
  // ============================================================

  _resetDrift() {
    this._driftSamples = []
    this._driftEMA = 0
    this._driftFactor = 1.0
    this._lastDriftSampleTime = 0
  }

  _sampleDrift(currentTime) {
    if (!this._lyricLines.length) return

    // 每 DRIFT_SAMPLE_INTERVAL 秒采样一次
    if (currentTime - this._lastDriftSampleTime < DRIFT_SAMPLE_INTERVAL) return
    this._lastDriftSampleTime = currentTime

    // 找当前理论歌词行索引
    const expectedLineIndex = this._findExpectedLineIndex(currentTime)

    // 找当前漂移修正后的实际行索引
    const actualLineIndex = this._findExpectedLineIndex(currentTime * this._driftFactor)

    // 漂移量 = 期望行 - 实际行
    const drift = expectedLineIndex - actualLineIndex

    this._driftSamples.push({ time: currentTime, drift })

    // EMA 平滑
    if (this._driftSamples.length === 1) {
      this._driftEMA = drift
    } else {
      this._driftEMA = DRIFT_EMA_ALPHA * drift + (1 - DRIFT_EMA_ALPHA) * this._driftEMA
    }

    // 至少 DRIFT_MIN_SAMPLES 个采样后才修正
    if (this._driftSamples.length < DRIFT_MIN_SAMPLES) return

    // 只在漂移超过阈值时修正
    if (Math.abs(this._driftEMA) < DRIFT_THRESHOLD) return

    // 计算修正因子
    const duration = this._audio.duration
    if (!duration) return

    // 每行平均时长
    const lyricOnly = this._lyricLines.filter(l => !l.isSection)
    const avgLineDuration = lyricOnly.length > 0
      ? (duration * (1 - PRELUDE_RATIO - OUTRO_RATIO)) / lyricOnly.length
      : duration / this._lyricLines.length

    // 漂移对应的时间偏移
    const timeOffset = this._driftEMA * avgLineDuration

    // 修正因子 = (currentTime + timeOffset) / currentTime
    const rawFactor = (currentTime + timeOffset) / currentTime
    const clampedFactor = Math.max(DRIFT_FACTOR_MIN, Math.min(DRIFT_FACTOR_MAX, rawFactor))

    this._driftFactor = clampedFactor
  }

  _findExpectedLineIndex(time) {
    for (let i = 0; i < this._lyricLines.length; i++) {
      const line = this._lyricLines[i]
      if (line.isSection) continue
      if (time >= line.startTime && time < line.endTime) return i
    }
    // 如果超出所有行，返回最后一行歌词行
    for (let i = this._lyricLines.length - 1; i >= 0; i--) {
      if (!this._lyricLines[i].isSection) return i
    }
    return -1
  }

  // ============================================================
  //  内部：当前歌曲引用
  // ============================================================

  get _currentSongRef() {
    return this._currentIndex >= 0 ? this._playlist[this._currentIndex] : null
  }
}