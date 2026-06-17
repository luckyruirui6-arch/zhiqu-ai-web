/**
 * 智曲AI Web — 创作页面
 *
 * AI 音乐创作核心页面，双栏布局：
 *   左栏 (60%) — 模式切换、歌名、歌词、灵感、风格/情绪/乐器、时长、生成按钮
 *   右栏 (40%) — Prompt 预览、生成进度、结果展示
 *
 * API:  DeepSeek (AI 写词) + MiniMax (AI 谱曲)
 */

import {
  generateLyrics,
  generateSongWithMinimax,
  generateInstrumentalWithMinimax
} from '../api.js'

import {
  GENRES,
  MOODS,
  INSTRUMENTS,
  addSong,
  randomCoverColor,
  formatDuration,
  loadMinimaxKey,
  loadDeepSeekKey,
  cacheAudioForSong
} from '../store.js'

import { icon } from '../app.js'

// ============================================================
//  内部状态
// ============================================================

let _container = null
let _state = null
let _app = null

/** 当前模式: 'song' | 'instrumental' */
let _mode = 'song'
/** 歌名 */
let _title = ''
/** 歌词文本 */
let _lyrics = ''
/** 歌词语言: 'zh' | 'en' | 'ja' | 'ko' */
let _lyricLanguage = 'zh'
/** 当前正在 AI 写词 (DeepSeek loading) */
let _isWritingLyrics = false
/** 创作灵感 */
let _inspiration = ''
/** 选中风格 (单对象) */
let _selectedGenre = null
/** 选中情绪 (单对象) */
let _selectedMood = null
/** 选中乐器 id 集合 */
let _selectedInstruments = new Set()
/** 生成时长 (秒) */
let _duration = 180
/** 是否正在生成中 */
let _isGenerating = false
/** 取消生成控制器 */
let _abortController = null
/** 当前进度百分比 0-100 */
let _progress = 0
/** 当前阶段文本 */
let _phaseText = ''
/** 进度阶段步骤索引: 0=AI写词 1=AI谱曲 2=完成 */
let _phaseStep = 0
/** 生成结果歌曲对象 */
let _resultSong = null
/** 进度模拟的定时器 ID */
let _progressTimer = null
/** 取消标志 */
let _cancelled = false
/** 生成完成标志（API 返回，但进度模拟可能还在跑） */
let _generationDone = false
/** 已完成的阶段列表 */
let _completedPhases = []

// 事件处理器引用（用于 unmount 清理）
let _handlers = {}

// ============================================================
//  SVG 图标（页面内定义，无 emoji）
// ============================================================

const ICONS = {
  // 音乐音符
  musicNote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="18" r="3"/><path d="M11 18V6l10-3v11"/><circle cx="18" cy="16" r="3"/></svg>',

  // 播放按钮 (filled)
  playFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5L7 4.5z"/></svg>',

  // 暂停按钮
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',

  // 关闭
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',

  // 加载旋转器
  spinner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="animation:spin 1s linear infinite"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>',

  // 勾选
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 12 10 18 20 6"/></svg>',

  // 魔杖 / AI
  sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z"/><path d="M4 17l.75 2.25L7 20l-2.25.75L4 23l-.75-2.25L1 20l2.25-.75z"/><path d="M19 17l.5 1.5L21 19l-1.5.5-.5 1.5-.5-1.5L17 19l1.5-.5z"/></svg>',

  // 警告
  alertTriangle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',

  // 扬声器
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><path d="M15.54 8.46a5 5 0 010 7.07"/></svg>',

  // 歌曲模式图标 (音符)
  song: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="18" r="3"/><path d="M11 18V6l10-3v11"/><circle cx="18" cy="16" r="3"/></svg>',

  // 纯音乐图标 (波形)
  instrumental: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="6" y2="12"/><line x1="8" y1="7" x2="12" y2="17"/><line x1="14" y1="4" x2="18" y2="20"/><line x1="20" y1="9" x2="22" y2="9"/></svg>',

  // 下载
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',

  // 箭头
  chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>'
}

// ============================================================
//  render() — 返回 HTML 字符串
// ============================================================

export function render(state) {
  _state = state

  // 如果正在生成中，保持状态
  // 否则重置为默认
  if (!_isGenerating) {
    resetState()
  }

  return /* html */ `
    ${_renderStyles()}
    <div class="create-page" id="create-page-root">

      <!-- ========== 左栏：创作表单 ========== -->
      <div class="create-form" id="create-form">

        ${_renderModeToggle()}
        ${_renderTitleInput()}
        ${_renderLyricsSection()}
        ${_renderInspirationInput()}
        ${_renderGenreSection()}
        ${_renderMoodSection()}
        ${_renderInstrumentSection()}
        ${_renderDurationSlider()}
        ${_renderGenerateButton()}

      </div>

      <!-- ========== 右栏：预览 & 状态 ========== -->
      <div class="create-preview" id="create-preview">
        ${_renderPromptPreview()}
        ${_renderProgressSection()}
        ${_renderResultSection()}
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

  // --- 模式切换 ---
  bindToggle('#mode-toggle-song', () => switchMode('song'))
  bindToggle('#mode-toggle-instrumental', () => switchMode('instrumental'))

  // --- 歌名输入 ---
  bindInput('#create-title-input', (el) => { _title = el.value.trim() })

  // --- 歌词输入 ---
  bindInput('#create-lyrics-textarea', (el) => {
    _lyrics = el.value
    _updateTextareaCount('#create-lyrics-textarea', '#create-lyrics-count', { max: 800 })
  })

  // --- 语言芯片 ---
  bindClick('.lang-chip', (el) => {
    const lang = el.getAttribute('data-lang')
    if (lang) setLyricLanguage(lang)
  })

  // --- AI 写词按钮 ---
  bindClick('#ai-write-lyrics-btn', () => handleAIWriteLyrics())

  // --- 灵感输入 ---
  bindInput('#create-inspiration-textarea', (el) => {
    _inspiration = el.value
    _updateTextareaCount('#create-inspiration-textarea', '#create-inspiration-count', { max: 200, format: 'slash' })
  })

  // --- 风格芯片 ---
  bindClick('#genre-scroll .chip', (el) => {
    const id = parseInt(el.getAttribute('data-genre-id'))
    const genre = GENRES.find(g => g.id === id)
    if (genre) selectGenre(genre)
  })

  // --- 情绪芯片 ---
  bindClick('#mood-scroll .chip', (el) => {
    const id = parseInt(el.getAttribute('data-mood-id'))
    const mood = MOODS.find(m => m.id === id)
    if (mood) selectMood(mood)
  })

  // --- 乐器芯片 ---
  bindClick('#instrument-scroll .chip', (el) => {
    const id = el.getAttribute('data-instrument-id')
    toggleInstrument(id)
  })

  // --- 时长滑块 ---
  const slider = container.querySelector('#duration-slider')
  if (slider) {
    _handlers.durationInput = () => {
      _duration = parseInt(slider.value)
      updateDurationDisplay()
    }
    slider.addEventListener('input', _handlers.durationInput)
  }

  // --- 生成按钮 ---
  bindClick('#generate-btn', () => handleGenerate())

  // --- 取消按钮 ---
  bindClick('#cancel-generate-btn', () => cancelGeneration())

  // --- 结果：播放按钮 ---
  bindClick('#result-play-btn', () => handleResultPlay())

  // --- 结果：关闭按钮 ---
  bindClick('#result-close-btn', () => closeResult())

  // --- 结果：下载按钮 ---
  bindClick('#result-download-btn', () => handleDownload())

  // --- 监听预填事件 ---
  window.addEventListener('home:preselect-genre', _handlePreselectGenre)
  window.addEventListener('home:preselect-inspiration', _handlePreselectInspiration)
  window.addEventListener('create:preselect-genre', _handlePreselectGenre)
  window.addEventListener('create:preselect-inspiration', _handlePreselectInspiration)

  // 如果正在生成中，恢复进度显示
  if (_isGenerating) {
    updateProgressUI()
  }

  // 初始显示/隐藏歌词区
  toggleLyricsSection()

  // 初始字符计数（确保即使有预填内容也显示）
  _updateTextareaCount('#create-lyrics-textarea', '#create-lyrics-count', { max: 800 })
  _updateTextareaCount('#create-inspiration-textarea', '#create-inspiration-count', { max: 200, format: 'slash' })
  // 初始 Prompt 字符计数
  updatePromptPreview()
}

// ============================================================
//  unmount() — 清理事件监听器
// ============================================================

export function unmount() {
  // 移除 DOM 事件
  for (const [selector, { type, handler }] of Object.entries(_handlers)) {
    if (type === 'click') {
      const els = _container?.querySelectorAll(selector)
      els?.forEach(el => el.removeEventListener('click', handler))
    }
  }

  // 移除 slider 事件
  if (_handlers.durationInput) {
    const slider = _container?.querySelector('#duration-slider')
    slider?.removeEventListener('input', _handlers.durationInput)
  }

  // 移除 input 事件
  if (_handlers.titleInput) {
    const el = _container?.querySelector('#create-title-input')
    el?.removeEventListener('input', _handlers.titleInput)
  }
  if (_handlers.lyricsInput) {
    const el = _container?.querySelector('#create-lyrics-textarea')
    el?.removeEventListener('input', _handlers.lyricsInput)
  }
  if (_handlers.inspirationInput) {
    const el = _container?.querySelector('#create-inspiration-textarea')
    el?.removeEventListener('input', _handlers.inspirationInput)
  }

  // 移除 window 事件
  window.removeEventListener('home:preselect-genre', _handlePreselectGenre)
  window.removeEventListener('home:preselect-inspiration', _handlePreselectInspiration)
  window.removeEventListener('create:preselect-genre', _handlePreselectGenre)
  window.removeEventListener('create:preselect-inspiration', _handlePreselectInspiration)

  // 清除进度定时器
  clearProgressTimer()

  _handlers = {}
  _container = null
  _state = null
  _app = null
}

// ============================================================
//  状态管理
// ============================================================

function resetState() {
  _mode = 'song'
  _title = ''
  _lyrics = ''
  _lyricLanguage = 'zh'
  _isWritingLyrics = false
  _inspiration = ''
  _selectedGenre = null
  _selectedMood = null
  _selectedInstruments = new Set()
  _duration = 180
  _isGenerating = false
  _abortController = null
  _progress = 0
  _phaseText = ''
  _phaseStep = 0
  _resultSong = null
  _cancelled = false
  _generationDone = false
  _generationDone = false
  _completedPhases = []
  clearProgressTimer()
}

function switchMode(mode) {
  if (_isGenerating) return
  _mode = mode

  // 更新模式切换 UI
  const songBtn = _container?.querySelector('#mode-toggle-song')
  const instBtn = _container?.querySelector('#mode-toggle-instrumental')
  songBtn?.classList.toggle('active', mode === 'song')
  instBtn?.classList.toggle('active', mode === 'instrumental')

  // 显示/隐藏歌词区
  toggleLyricsSection()

  // 更新生成按钮文案
  updateGenerateButtonText()

  // 更新预览
  updatePromptPreview()
}

function setLyricLanguage(lang) {
  if (_isWritingLyrics || _isGenerating) return
  _lyricLanguage = lang

  // 更新语言芯片 UI
  const chips = _container?.querySelectorAll('.lang-chip')
  chips?.forEach(c => {
    c.classList.toggle('active', c.getAttribute('data-lang') === lang)
  })
}

function selectGenre(genre) {
  if (_isGenerating) return
  _selectedGenre = genre

  // 更新风格芯片 UI
  const chips = _container?.querySelectorAll('#genre-scroll .chip')
  chips?.forEach(c => {
    const id = parseInt(c.getAttribute('data-genre-id'))
    c.classList.toggle('active', id === genre.id)
  })

  updatePromptPreview()
}

function selectMood(mood) {
  if (_isGenerating) return
  _selectedMood = mood

  // 更新情绪芯片 UI
  const chips = _container?.querySelectorAll('#mood-scroll .chip')
  chips?.forEach(c => {
    const id = parseInt(c.getAttribute('data-mood-id'))
    c.classList.toggle('active', id === mood.id)
  })

  updatePromptPreview()
}

function toggleInstrument(id) {
  if (_isGenerating) return
  if (_selectedInstruments.has(id)) {
    _selectedInstruments.delete(id)
  } else {
    _selectedInstruments.add(id)
  }

  // 更新乐器芯片 UI
  const chips = _container?.querySelectorAll('#instrument-scroll .chip')
  chips?.forEach(c => {
    const chipId = c.getAttribute('data-instrument-id')
    c.classList.toggle('active', _selectedInstruments.has(chipId))
  })

  updatePromptPreview()
}

function updateDurationDisplay() {
  const el = _container?.querySelector('#duration-value')
  if (el) {
    el.textContent = `${_duration} 秒`
  }
  updatePromptPreview()
}

function updateGenerateButtonText() {
  const btn = _container?.querySelector('#generate-btn-text')
  if (btn) {
    btn.textContent = _mode === 'song' ? '开始创作歌曲' : '开始创作纯音乐'
  }
}

function toggleLyricsSection() {
  const section = _container?.querySelector('#lyrics-section')
  if (section) {
    section.style.display = _mode === 'song' ? '' : 'none'
  }
}

// ============================================================
//  Prompt 预览
// ============================================================

function buildPromptText() {
  const parts = []

  if (_mode === 'song') {
    parts.push('歌曲模式')
    if (_title) parts.push(`歌名: "${_title}"`)
    if (_lyrics) parts.push(`已填写歌词 (${_lyricLanguage})`)
  } else {
    parts.push('纯音乐模式')
  }

  if (_selectedGenre) {
    parts.push(`风格: ${_selectedGenre.name}`)
  } else {
    parts.push('风格: 未选择')
  }

  if (_selectedMood) {
    parts.push(`情绪: ${_selectedMood.name}`)
  }

  if (_selectedInstruments.size > 0) {
    const names = []
    for (const id of _selectedInstruments) {
      const inst = INSTRUMENTS.find(i => i.id === id)
      if (inst) names.push(inst.name)
    }
    parts.push(`乐器: ${names.join('、')}`)
  }

  if (_inspiration) {
    parts.push(`灵感: "${_inspiration}"`)
  }

  parts.push(`时长: ${_duration} 秒`)

  return parts.join(' · ')
}

function buildApiPrompt() {
  const parts = []

  if (_selectedGenre) {
    parts.push(_selectedGenre.prompt)
  }

  if (_selectedMood) {
    parts.push(_selectedMood.prompt)
  }

  for (const id of _selectedInstruments) {
    const inst = INSTRUMENTS.find(i => i.id === id)
    if (inst) parts.push(inst.prompt)
  }

  if (_inspiration) {
    parts.push(_inspiration)
  }

  return parts.join(', ')
}

function updatePromptPreview() {
  const el = _container?.querySelector('#prompt-preview-text')
  if (el) {
    el.textContent = buildPromptText()
  }
  // 同步更新 Prompt 字符计数
  const countEl = _container?.querySelector('#prompt-char-count')
  if (countEl) {
    const text = buildPromptText()
    const len = [...text].length // 按字符数（含中文）
    countEl.textContent = `${len} 字`
  }
}

/**
 * 更新 textarea 字符计数
 * @param {string} inputSel - textarea 选择器
 * @param {string} countSel - 计数元素选择器
 * @param {object} options - { max, warning, danger, format: 'plain'|'slash' }
 */
function _updateTextareaCount(inputSel, countSel, options = {}) {
  if (!_container) return
  const ta = _container.querySelector(inputSel)
  const ct = _container.querySelector(countSel)
  if (!ta || !ct) return
  const len = [...ta.value].length
  const max = options.max || 200
  const warning = options.warning || Math.floor(max * 0.8)
  const danger = options.danger || max
  const format = options.format || 'plain'

  ct.textContent = format === 'slash' ? `${len} / ${max}` : `${len} 字`

  // 移除状态 class
  ct.classList.remove('warning', 'danger')
  if (len >= danger) ct.classList.add('danger')
  else if (len >= warning) ct.classList.add('warning')
}

// ============================================================
//  AI 写词 (DeepSeek)
// ============================================================

async function handleAIWriteLyrics() {
  if (_isWritingLyrics || _isGenerating) return

  if (!_inspiration.trim() && !_title.trim()) {
    _app?.showToast('请先输入歌名或创作灵感', 'warning')
    return
  }

  // 检查 API Key
  const dsKey = loadDeepSeekKey()
  if (!dsKey) {
    _app?.showToast('请在设置中配置 DeepSeek API Key', 'error')
    return
  }

  _isWritingLyrics = true
  updateAIWriteButton(true)

  const prompt = _inspiration || _title || '创作一首歌'

  try {
    const result = await generateLyrics(prompt, { language: _lyricLanguage })

    // 自动填充标题
    if (result.title && !_title.trim()) {
      _title = result.title
      const titleInput = _container?.querySelector('#create-title-input')
      if (titleInput) {
        titleInput.value = result.title
        titleInput.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }

    // 填充歌词
    _lyrics = result.lyrics
    const lyricsTextarea = _container?.querySelector('#create-lyrics-textarea')
    if (lyricsTextarea) {
      lyricsTextarea.value = result.lyrics
      lyricsTextarea.dispatchEvent(new Event('input', { bubbles: true }))
    }

    // 同步字符计数
    _updateTextareaCount('#create-lyrics-textarea', '#create-lyrics-count', { max: 800 })

    _app?.showToast('AI 歌词已生成', 'success')
    updatePromptPreview()
  } catch (error) {
    console.error('[Create] AI 写词失败:', error)
    _app?.showToast(error.message || 'AI 写词失败，请重试', 'error')
  } finally {
    _isWritingLyrics = false
    updateAIWriteButton(false)
  }
}

function updateAIWriteButton(loading) {
  const btn = _container?.querySelector('#ai-write-lyrics-btn')
  const spinner = _container?.querySelector('#ai-write-lyrics-spinner')
  const text = _container?.querySelector('#ai-write-lyrics-text')

  if (btn) {
    btn.disabled = loading
    btn.style.opacity = loading ? '0.6' : '1'
  }
  if (spinner) {
    spinner.style.display = loading ? '' : 'none'
  }
  if (text) {
    text.textContent = loading ? '生成中…' : 'AI 写词'
  }
}

// ============================================================
//  生成流程
// ============================================================

async function handleGenerate() {
  if (_isGenerating) return

  // 验证：必须选择风格
  if (!_selectedGenre) {
    _app?.showToast('请至少选择一种音乐风格', 'warning')
    return
  }

  // 纯音乐模式：必须有灵感或prompt信息
  if (_mode === 'instrumental' && !_inspiration.trim() && !_selectedMood) {
    _app?.showToast('请输入创作灵感或选择情绪', 'warning')
    return
  }

  // 歌曲模式：必须有歌词
  if (_mode === 'song' && !_lyrics.trim()) {
    // 自动生成歌词
    await autoGenerateLyrics()
    if (_cancelled) return
    if (!_lyrics.trim()) {
      _app?.showToast('请输入歌词或使用 AI 写词生成', 'warning')
      return
    }
  }

  _isGenerating = true
  _cancelled = false
  _generationDone = false
  _progress = 0
  _phaseStep = 0
  _phaseText = ''
  _resultSong = null
  _completedPhases = []

  // 切换到生成状态 UI
  updateGenerateUI(true)
  updateProgressUI()

  try {
    let audioResult

    // 并行执行：进度模拟 + MiniMax API 调用
    const progressPromise = simulateMiniMaxProgress()

    const apiPromise = (_mode === 'song')
      ? generateSongWithMinimax(_lyrics, buildApiPrompt(), _title)
      : generateInstrumentalWithMinimax(buildApiPrompt(), _title)

    audioResult = await apiPromise

    if (_cancelled) return

    // 标记完成，停止进度模拟
    _generationDone = true
    clearProgressTimer()

    // 填充剩余进度到 100%
    _progress = 100
    _phaseStep = 2
    _phaseText = '创作完成！'
    _completedPhases = ['AI写词', 'AI谱曲', '完成']
    updateProgressUI()

    // 创建歌曲对象
    const coverColor = randomCoverColor()
    _resultSong = {
      id: 'song_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      title: _title || (_mode === 'song' ? '未命名歌曲' : '未命名纯音乐'),
      audioUrl: audioResult.url,
      duration: audioResult.duration || _duration,
      genre: _selectedGenre,
      genreName: _selectedGenre?.name || '未知',
      mood: _selectedMood,
      moodName: _selectedMood?.name || '',
      instruments: [..._selectedInstruments],
      coverGradient: coverColor.start,
      coverGradientEnd: coverColor.end,
      rawLyrics: _mode === 'song' ? _lyrics : '',
      isInstrumental: _mode === 'instrumental',
      inspiration: _inspiration,
      createdAt: new Date().toISOString(),
      model: audioResult.model || ''
    }

    // 保存到 store
    addSong(_resultSong)

    // 后台缓存音频到 IndexedDB（防止 URL 过期）
    cacheAudioForSong(_resultSong.id, _resultSong.audioUrl).catch(() => {})

    // 显示结果
    updateResultUI()

    _app?.showToast(_mode === 'song' ? '歌曲创作完成！' : '纯音乐创作完成！', 'success')

  } catch (error) {
    if (_cancelled) return

    console.error('[Create] 生成失败:', error)
    _app?.showToast(error.message || '生成失败，请重试', 'error')

    // 重置状态
    _isGenerating = false
    updateGenerateUI(false)
    updateProgressUI()
  }
}

async function autoGenerateLyrics() {
  _phaseText = 'AI 正在创作歌词…'
  _phaseStep = 0
  _completedPhases = []
  updateProgressUI()

  // 模拟进度 0 → 15%
  await simulateProgress(0, 15, 2000)

  if (_cancelled) return

  try {
    const prompt = _inspiration || _title || '创作一首歌'
    const result = await generateLyrics(prompt, { language: _lyricLanguage })

    if (_cancelled) return

    // 填充
    if (result.title && !_title.trim()) {
      _title = result.title
      const titleInput = _container?.querySelector('#create-title-input')
      if (titleInput) {
        titleInput.value = result.title
        titleInput.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }

    _lyrics = result.lyrics
    const lyricsTextarea = _container?.querySelector('#create-lyrics-textarea')
    if (lyricsTextarea) {
      lyricsTextarea.value = result.lyrics
      lyricsTextarea.dispatchEvent(new Event('input', { bubbles: true }))
    }

    // 同步字符计数
    _updateTextareaCount('#create-lyrics-textarea', '#create-lyrics-count', { max: 800 })

    _completedPhases.push('AI写词')
    updateProgressUI()

  } catch (error) {
    if (_cancelled) return
    throw error
  }
}

/**
 * 在 MiniMax API 调用期间模拟进度
 * 注意：实际 MiniMax API 是同步调用，所以进度是模拟的
 */
async function simulateMiniMaxProgress() {
  // 阶段 1: 编排旋律 — 20% → 45% (~15s)
  _phaseText = '正在编排旋律…'
  _phaseStep = 1
  updateProgressUI()
  if (_cancelled) throw new Error('cancelled')
  await simulateProgress(20, 45, 15000)

  // 阶段 2: 合成人声 — 45% → 70% (~25s)
  _phaseText = _mode === 'song' ? '正在合成人声…' : '正在丰富和声…'
  updateProgressUI()
  if (_cancelled) throw new Error('cancelled')
  await simulateProgress(45, 70, 25000)

  // 阶段 3: 混音渲染 — 70% → 90% (~30s)
  _phaseText = '正在混音渲染…'
  updateProgressUI()
  if (_cancelled) throw new Error('cancelled')
  await simulateProgress(70, 90, 30000)

  // 阶段 4: 收尾 — 90% → 95% (~20s)
  _phaseText = '即将完成…'
  updateProgressUI()
  if (_cancelled) throw new Error('cancelled')
  await simulateProgress(90, 95, 20000)
}

function simulateProgress(from, to, durationMs) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now()
    const step = () => {
      if (_cancelled || _generationDone) {
        clearProgressTimer()
        resolve() // 安静结束，不抛异常
        return
      }

      const elapsed = Date.now() - startTime
      const ratio = Math.min(elapsed / durationMs, 1)
      _progress = Math.round(from + (to - from) * ratio)
      updateProgressUI()

      if (ratio < 1) {
        _progressTimer = setTimeout(step, 200)
      } else {
        _progress = to
        updateProgressUI()
        resolve()
      }
    }
    step()
  })
}

function clearProgressTimer() {
  if (_progressTimer) {
    clearTimeout(_progressTimer)
    _progressTimer = null
  }
}

function cancelGeneration() {
  _cancelled = true
  _generationDone = true
  clearProgressTimer()
  _isGenerating = false
  _phaseText = ''
  _progress = 0
  _phaseStep = 0
  _completedPhases = []

  updateGenerateUI(false)
  updateProgressUI()

  _app?.showToast('已取消生成', 'info')
}

// ============================================================
//  UI 更新
// ============================================================

function updateGenerateUI(generating) {
  // 生成按钮
  const btn = _container?.querySelector('#generate-btn')
  const btnText = _container?.querySelector('#generate-btn-text')
  const btnSpinner = _container?.querySelector('#generate-btn-spinner')

  if (btn) {
    btn.disabled = generating
    btn.style.opacity = generating ? '0.7' : '1'
  }
  if (btnSpinner) {
    btnSpinner.style.display = generating ? '' : 'none'
  }
  if (btnText) {
    btnText.textContent = generating ? '生成中…' : (_mode === 'song' ? '开始创作歌曲' : '开始创作纯音乐')
  }

  // 禁用/启用表单
  const form = _container?.querySelector('#create-form')
  const inputs = form?.querySelectorAll('input, textarea, button, .chip')
  inputs?.forEach(el => {
    if (generating) {
      el.setAttribute('disabled', '')
      el.style.pointerEvents = 'none'
    } else {
      el.removeAttribute('disabled')
      el.style.pointerEvents = ''
    }
  })

  // 显示/隐藏提示文本
  const hint = _container?.querySelector('#generate-hint')
  if (hint) {
    hint.style.display = generating ? 'none' : ''
  }

  // 显示/隐藏进度区
  const progressSection = _container?.querySelector('#progress-section')
  if (progressSection) {
    progressSection.style.display = generating ? '' : 'none'
  }

  // 显示/隐藏取消按钮
  const cancelBtn = _container?.querySelector('#cancel-generate-btn')
  if (cancelBtn) {
    cancelBtn.style.display = generating ? '' : 'none'
  }
}

function updateProgressUI() {
  // 进度条
  const fill = _container?.querySelector('#gen-progress-fill')
  if (fill) {
    fill.style.width = _progress + '%'
  }

  // 百分比文本
  const pct = _container?.querySelector('#gen-progress-pct')
  if (pct) {
    pct.textContent = _progress + '%'
  }

  // 阶段文本
  const msg = _container?.querySelector('#gen-phase-text')
  if (msg) {
    msg.textContent = _phaseText
  }

  // 阶段步骤
  const steps = ['AI写词', 'AI谱曲', '完成']
  const stepsContainer = _container?.querySelector('#gen-steps')
  if (stepsContainer) {
    // 仅在歌曲模式显示 "AI写词" 步骤 (纯音乐直接跳到谱曲)
    const stepEls = stepsContainer.querySelectorAll('.generation-step')
    stepEls.forEach((el, idx) => {
      el.classList.remove('completed', 'active')
      if (_completedPhases.includes(steps[idx])) {
        el.classList.add('completed')
      } else if (idx === _phaseStep && _isGenerating) {
        el.classList.add('active')
      }
    })
  }
}

function updateResultUI() {
  const section = _container?.querySelector('#result-section')
  if (!section) return

  if (!_resultSong) {
    section.style.display = 'none'
    return
  }

  section.style.display = ''

  // 封面渐变背景
  const cover = _container?.querySelector('#result-cover')
  if (cover && _resultSong.coverGradient && _resultSong.coverGradientEnd) {
    cover.style.background = `linear-gradient(135deg, ${_resultSong.coverGradient}, ${_resultSong.coverGradientEnd})`
  }

  // 封面首字
  const coverChar = _container?.querySelector('#result-cover-char')
  if (coverChar) {
    const title = _resultSong.title || ''
    coverChar.textContent = title.charAt(0)
  }

  // 标题
  const titleEl = _container?.querySelector('#result-title')
  if (titleEl) {
    titleEl.textContent = _resultSong.title || '未命名'
  }

  // 风格
  const genreEl = _container?.querySelector('#result-genre')
  if (genreEl) {
    genreEl.textContent = _resultSong.genreName || ''
  }

  // 时长
  const durationEl = _container?.querySelector('#result-duration')
  if (durationEl) {
    durationEl.textContent = formatDuration(_resultSong.duration)
  }

  // 隐藏进度区
  const progressSection = _container?.querySelector('#progress-section')
  if (progressSection) {
    progressSection.style.display = 'none'
  }
}

// ============================================================
//  结果操作
// ============================================================

function handleResultPlay() {
  if (!_resultSong || !_resultSong.audioUrl) return

  _app?.audioPlayer?.playSong(_resultSong)
  _app?.navigate('play')
}

function closeResult() {
  _resultSong = null
  _isGenerating = false
  updateGenerateUI(false)
  updateProgressUI()

  const section = _container?.querySelector('#result-section')
  if (section) {
    section.style.display = 'none'
  }
}

function handleDownload() {
  if (!_resultSong || !_resultSong.audioUrl) return

  const a = document.createElement('a')
  a.href = _resultSong.audioUrl
  a.download = (_resultSong.title || 'song') + '.mp3'
  a.rel = 'noopener'
  a.target = '_blank'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => document.body.removeChild(a), 200)

  _app?.showToast('已开始下载', 'success')
}

// ============================================================
//  预填事件处理
// ============================================================

function _handlePreselectGenre(e) {
  const { genreId } = e.detail || {}
  if (!genreId) return
  const genre = GENRES.find(g => g.id === genreId)
  if (genre) selectGenre(genre)
}

function _handlePreselectInspiration(e) {
  const { title, desc } = e.detail || {}
  const text = title || desc || ''
  if (!text) return

  _inspiration = text

  // 需要延迟一下，确保 DOM 就绪
  setTimeout(() => {
    const el = _container?.querySelector('#create-inspiration-textarea')
    if (el) {
      el.value = text
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    // 同步字符计数
    _updateTextareaCount('#create-inspiration-textarea', '#create-inspiration-count', { max: 200, format: 'slash' })
    updatePromptPreview()
  }, 150)
}

// ============================================================
//  事件绑定辅助
// ============================================================

function bindClick(selector, handler) {
  if (!_container) return
  const els = _container.querySelectorAll(selector)
  if (!els.length) return

  const wrapped = (e) => {
    const el = e.target.closest(selector)
    if (el) handler(el, e)
  }

  els.forEach(el => el.addEventListener('click', wrapped))
  _handlers[selector] = { type: 'click', handler: wrapped }
}

function bindToggle(selector, handler) {
  if (!_container) return
  const el = _container.querySelector(selector)
  if (!el) return

  const wrapped = () => handler()
  el.addEventListener('click', wrapped)
  _handlers[selector] = { type: 'click', handler: wrapped }
}

function bindInput(selector, handler) {
  if (!_container) return
  const el = _container.querySelector(selector)
  if (!el) return

  const wrapped = () => handler(el)
  el.addEventListener('input', wrapped)

  // 存储以用于 unmount
  const key = selector.replace('#', '') + 'Input'
  _handlers[key] = wrapped
}

// ============================================================
//  区块渲染函数（纯 HTML 生成）
// ============================================================

function _renderStyles() {
  return /* html */ `
    <style>
      /* --- 歌词语言芯片 --- */
      .lang-chips {
        display: flex;
        gap: var(--space-2);
        flex-shrink: 0;
      }

      .lang-chip {
        display: inline-flex;
        align-items: center;
        padding: var(--space-1) var(--space-3);
        border-radius: var(--radius-full);
        background: var(--color-bg-alt);
        border: 1px solid var(--color-border);
        color: var(--color-text-secondary);
        font-size: var(--text-2xs);
        font-weight: 500;
        cursor: pointer;
        transition: all var(--transition-fast);
        white-space: nowrap;
      }

      .lang-chip:hover {
        background: var(--color-surface);
        color: var(--color-text-primary);
        border-color: var(--color-text-tertiary);
      }

      .lang-chip.active {
        background: var(--color-accent-subtle);
        border-color: var(--color-accent);
        color: var(--color-accent);
      }

      /* --- AI 写词按钮 --- */
      .ai-write-btn {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-2) var(--space-4);
        border-radius: var(--radius-full);
        background: var(--color-accent-subtle);
        color: var(--color-accent);
        font-size: var(--text-xs);
        font-weight: 600;
        cursor: pointer;
        transition: all var(--transition-fast);
        border: 1px solid transparent;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .ai-write-btn:hover {
        background: var(--color-accent);
        color: var(--color-text-inverse);
        border-color: var(--color-accent);
        box-shadow: 0 2px 8px var(--color-accent-glow);
      }

      .ai-write-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
        pointer-events: none;
      }

      .ai-write-btn svg {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
      }

      /* --- 歌词区标题行 --- */
      .lyrics-header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--space-3);
      }

      .lyrics-header-left {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
      }

      .lyrics-header-right {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }

      /* --- 风格芯片 with 圆点 --- */
      .genre-chip {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-2) var(--space-4);
        border-radius: var(--radius-full);
        background: var(--color-surface);
        border: 1px solid var(--color-border);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
        transition: all var(--transition-fast);
        user-select: none;
      }

      .genre-chip:hover {
        background: var(--color-bg-alt);
        border-color: var(--color-text-tertiary);
        color: var(--color-text-primary);
      }

      .genre-chip.active {
        background: var(--color-accent-subtle);
        border-color: var(--color-accent);
        color: var(--color-accent);
      }

      .genre-chip-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      /* --- 生成大按钮 --- */
      .generate-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
        width: 100%;
        padding: var(--space-5) var(--space-6);
        border-radius: var(--radius-lg);
        background: var(--color-accent);
        color: var(--color-text-inverse);
        font-size: var(--text-base);
        font-weight: 700;
        cursor: pointer;
        transition: all var(--transition-base);
        box-shadow: 0 4px 16px var(--color-accent-glow);
        border: none;
      }

      .generate-btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 28px var(--color-accent-glow);
        background: var(--color-accent-hover);
      }

      .generate-btn:active {
        transform: scale(0.985);
      }

      .generate-btn:disabled {
        opacity: 0.7;
        cursor: not-allowed;
        pointer-events: none;
        transform: none;
      }

      .generate-btn svg {
        width: 20px;
        height: 20px;
      }

      .generate-hint {
        text-align: center;
        font-size: var(--text-xs);
        color: var(--color-text-tertiary);
        margin-top: var(--space-3);
      }

      /* --- 进度详情 --- */
      .progress-detail {
        padding: var(--space-6) 0;
      }

      .progress-pct {
        font-size: var(--text-3xl);
        font-weight: 800;
        color: var(--color-accent);
        text-align: center;
        margin-bottom: var(--space-4);
        font-variant-numeric: tabular-nums;
      }

      .progress-phase {
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
        text-align: center;
        margin-top: var(--space-4);
      }

      .cancel-generate-btn {
        display: block;
        margin: var(--space-4) auto 0;
        padding: var(--space-2) var(--space-5);
        border-radius: var(--radius-full);
        background: transparent;
        border: 1px solid var(--color-border);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        cursor: pointer;
        transition: all var(--transition-fast);
      }

      .cancel-generate-btn:hover {
        border-color: var(--color-danger);
        color: var(--color-danger);
      }

      /* --- 结果卡片 --- */
      .result-card {
        text-align: center;
        animation: scaleIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
      }

      .result-cover {
        width: 100%;
        max-width: 200px;
        aspect-ratio: 1;
        margin: 0 auto var(--space-5);
        border-radius: var(--radius-lg);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        position: relative;
        box-shadow: var(--shadow-lg);
      }

      .result-cover-char {
        color: rgba(255, 255, 255, 0.95);
        font-size: 4rem;
        font-weight: 800;
        line-height: 1;
        user-select: none;
        text-shadow: 0 2px 12px rgba(0, 0, 0, 0.15);
      }

      .result-info {
        margin-bottom: var(--space-6);
      }

      .result-title {
        font-size: var(--text-lg);
        font-weight: 700;
        color: var(--color-text-primary);
        margin-bottom: var(--space-1);
        word-break: break-word;
      }

      .result-meta {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
      }

      .result-meta-dot {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: var(--color-text-tertiary);
      }

      .result-actions {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        align-items: center;
      }

      .result-play-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-8);
        border-radius: var(--radius-full);
        background: var(--color-accent);
        color: var(--color-text-inverse);
        font-size: var(--text-sm);
        font-weight: 600;
        cursor: pointer;
        transition: all var(--transition-base);
        box-shadow: 0 2px 12px var(--color-accent-glow);
        border: none;
      }

      .result-play-btn:hover {
        transform: scale(1.04);
        box-shadow: 0 4px 20px var(--color-accent-glow);
      }

      .result-play-btn svg {
        width: 18px;
        height: 18px;
      }

      .result-secondary-actions {
        display: flex;
        gap: var(--space-2);
      }

      .result-secondary-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-1);
        padding: var(--space-2) var(--space-4);
        border-radius: var(--radius-full);
        background: var(--color-bg-alt);
        border: 1px solid var(--color-border);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        font-weight: 500;
        cursor: pointer;
        transition: all var(--transition-fast);
      }

      .result-secondary-btn:hover {
        background: var(--color-surface);
        color: var(--color-text-primary);
        border-color: var(--color-text-tertiary);
      }

      .result-secondary-btn svg {
        width: 14px;
        height: 14px;
      }

      /* --- 关键词标签 --- */
      .keyword-tag {
        display: inline-flex;
        align-items: center;
        padding: var(--space-1) var(--space-2);
        border-radius: var(--radius-sm);
        background: var(--color-bg-alt);
        font-size: var(--text-2xs);
        color: var(--color-text-secondary);
      }
    </style>
  `
}

function _renderModeToggle() {
  return /* html */ `
    <div class="mode-toggle" id="mode-toggle">
      <button class="mode-toggle-btn active" id="mode-toggle-song" aria-label="歌曲模式">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <span style="width:16px;height:16px;display:inline-flex;">${ICONS.song}</span>
          歌曲
        </span>
      </button>
      <button class="mode-toggle-btn" id="mode-toggle-instrumental" aria-label="纯音乐模式">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <span style="width:16px;height:16px;display:inline-flex;">${ICONS.instrumental}</span>
          纯音乐
        </span>
      </button>
    </div>
  `
}

function _renderTitleInput() {
  return /* html */ `
    <div class="create-form-section">
      <div class="create-form-section-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
        歌名
      </div>
      <input
        type="text"
        id="create-title-input"
        class="input"
        placeholder="给你的作品起个名字…"
        maxlength="50"
        value="${_escapeAttr(_title)}"
        aria-label="歌名"
      />
      <div class="form-hint" style="margin-top:var(--space-1);">可选，AI 也可根据灵感自动生成</div>
    </div>
  `
}

function _renderLyricsSection() {
  const langChips = ['中文', 'English', '日本語', '한국어'].map((name, idx) => {
    const lang = ['zh', 'en', 'ja', 'ko'][idx]
    return /* html */ `
      <button class="lang-chip${lang === _lyricLanguage ? ' active' : ''}" data-lang="${lang}">
        ${name}
      </button>
    `
  }).join('')

  return /* html */ `
    <div class="create-form-section" id="lyrics-section">
      <div class="lyrics-header-row">
        <div class="lyrics-header-left">
          <div class="create-form-section-title m-0" style="display:flex;align-items:center;gap:var(--space-2);">
            <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
            歌词
          </div>
          <div class="lang-chips" id="lang-chips">
            ${langChips}
          </div>
        </div>
        <button class="ai-write-btn" id="ai-write-lyrics-btn" aria-label="AI 写词">
          <span id="ai-write-lyrics-spinner" style="display:none;width:14px;height:14px;">${ICONS.spinner}</span>
          <span style="width:14px;height:14px;display:inline-flex;">${ICONS.sparkles}</span>
          <span id="ai-write-lyrics-text">AI 写词</span>
        </button>
      </div>
      <div class="textarea-with-count">
        <textarea
          id="create-lyrics-textarea"
          class="textarea"
          placeholder="输入歌词，或使用 AI 写词功能自动生成&#10;&#10;支持结构标记：[前奏]、[主歌1]、[副歌]、[主歌2]、[副歌]、[桥段]、[尾奏]"
          rows="10"
          style="margin-top:var(--space-4);"
          aria-label="歌词"
        >${_escapeHTML(_lyrics)}</textarea>
        <span class="textarea-count" id="create-lyrics-count">0 字</span>
      </div>
      <div class="form-hint" style="margin-top:var(--space-2);">
        <span style="color:var(--color-text-tertiary);">每行一句 · 段落间用空行分隔 · 可使用 [段标记]</span>
      </div>
    </div>
  `
}

function _renderInspirationInput() {
  return /* html */ `
    <div class="create-form-section">
      <div class="create-form-section-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
        创作灵感
      </div>
      <div class="textarea-with-count">
        <textarea
          id="create-inspiration-textarea"
          class="textarea"
          placeholder="描述你的创作灵感，比如「雨夜的爵士咖啡馆」或「星空下的海边漫步」..."
          rows="3"
          style="min-height:80px;"
          aria-label="创作灵感"
        >${_escapeHTML(_inspiration)}</textarea>
        <span class="textarea-count" id="create-inspiration-count">0 / 200</span>
      </div>
      <div class="form-hint" style="margin-top:var(--space-1);">描述情绪、场景或故事，AI 会据此创作</div>
    </div>
  `
}

function _renderGenreSection() {
  const chips = GENRES.map(g => /* html */ `
    <button
      class="genre-chip${_selectedGenre?.id === g.id ? ' active' : ''}"
      data-genre-id="${g.id}"
      aria-label="${g.name}风格"
    >
      <span class="genre-chip-dot" style="background:${g.solidColor};"></span>
      ${g.name}
    </button>
  `).join('')

  return /* html */ `
    <div class="create-form-section">
      <div class="create-form-section-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
        音乐风格
        <span class="text-xs text-accent" style="margin-left:auto;">*必选</span>
      </div>
      <div class="chip-group-scroll" id="genre-scroll">
        ${chips}
      </div>
    </div>
  `
}

function _renderMoodSection() {
  const chips = MOODS.map(m => /* html */ `
    <button
      class="chip${_selectedMood?.id === m.id ? ' active' : ''}"
      data-mood-id="${m.id}"
      aria-label="${m.name}情绪"
    >
      ${m.name}
    </button>
  `).join('')

  return /* html */ `
    <div class="create-form-section">
      <div class="create-form-section-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
        情绪氛围
      </div>
      <div class="chip-group-scroll" id="mood-scroll">
        ${chips}
      </div>
    </div>
  `
}

function _renderInstrumentSection() {
  const chips = INSTRUMENTS.map(inst => /* html */ `
    <button
      class="chip${_selectedInstruments.has(inst.id) ? ' active' : ''}"
      data-instrument-id="${inst.id}"
      aria-label="乐器: ${inst.name}"
    >
      ${inst.name}
    </button>
  `).join('')

  return /* html */ `
    <div class="create-form-section">
      <div class="create-form-section-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
        乐器选择
        <span class="text-xs text-secondary" style="margin-left:auto;">可多选</span>
      </div>
      <div class="chip-group-scroll" id="instrument-scroll">
        ${chips}
      </div>
    </div>
  `
}

function _renderDurationSlider() {
  return /* html */ `
    <div class="create-form-section">
      <div class="duration-value">
        <span class="duration-label" style="display:flex;align-items:center;gap:var(--space-2);">
          <span style="width:6px;height:6px;border-radius:50%;background:var(--color-accent);"></span>
          时长
        </span>
        <span class="duration-number" id="duration-value">${_duration} 秒</span>
      </div>
      <input
        type="range"
        id="duration-slider"
        class="range-slider"
        min="60"
        max="300"
        step="10"
        value="${_duration}"
        aria-label="时长选择"
      />
      <div style="display:flex;justify-content:space-between;font-size:var(--text-2xs);color:var(--color-text-tertiary);margin-top:var(--space-1);">
        <span>60秒</span>
        <span>300秒</span>
      </div>
    </div>
  `
}

function _renderGenerateButton() {
  return /* html */ `
    <div style="padding: var(--space-2) 0;">
      <button
        class="generate-btn"
        id="generate-btn"
        aria-label="开始创作"
      >
        <span id="generate-btn-spinner" style="display:none;width:20px;height:20px;">${ICONS.spinner}</span>
        <span style="width:20px;height:20px;display:inline-flex;">${ICONS.sparkles}</span>
        <span id="generate-btn-text">${_mode === 'song' ? '开始创作歌曲' : '开始创作纯音乐'}</span>
      </button>
      <p class="generate-hint" id="generate-hint">预计需要 1-5 分钟</p>
    </div>
  `
}

function _renderPromptPreview() {
  const promptText = buildPromptText()
  const hasContent = promptText.length > 5

  return /* html */ `
    <div class="create-preview-card" id="prompt-preview-card">
      <div class="create-preview-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:16px;height:16px;display:inline-flex;color:var(--color-accent);">${ICONS.sparkles}</span>
        Prompt 预览
      </div>

      <!-- 封面占位 -->
      <div class="preview-cover${!_isGenerating ? '' : ' generating'}" id="preview-cover">
        ${hasContent
          ? `<span style="
              font-size:3rem;
              font-weight:800;
              color:var(--color-accent);
              opacity:0.4;
              user-select:none;
            ">${_mode === 'song' ? '♪' : '♫'}</span>`
          : ICONS.volume
        }
      </div>

      <!-- Prompt 文本 -->
      <div class="preview-status prompt-preview-text" id="prompt-preview-text">
        ${_escapeHTML(promptText)}
      </div>

      <!-- Prompt 字符计数 -->
      <div class="preview-meta-row">
        <span style="opacity:0.6;">Prompt</span>
        <span class="preview-char-count" id="prompt-char-count">0 字</span>
      </div>

      <!-- 关键词标签 -->
      <div style="display:flex;flex-wrap:wrap;gap:var(--space-1);justify-content:center;margin-top:var(--space-3);">
        ${_selectedGenre ? `<span class="keyword-tag">${_escapeHTML(_selectedGenre.name)}</span>` : ''}
        ${_selectedMood ? `<span class="keyword-tag">${_escapeHTML(_selectedMood.name)}</span>` : ''}
        ${[..._selectedInstruments].map(id => {
          const inst = INSTRUMENTS.find(i => i.id === id)
          return inst ? `<span class="keyword-tag">${_escapeHTML(inst.name)}</span>` : ''
        }).join('')}
      </div>
    </div>
  `
}

function _renderProgressSection() {
  return /* html */ `
    <div class="create-preview-card" id="progress-section" style="display:none;margin-top:var(--space-6);">
      <div class="create-preview-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:16px;height:16px;display:inline-flex;color:var(--color-accent);animation:pulse 2s ease-in-out infinite;">${ICONS.sparkles}</span>
        生成进度
      </div>

      <div class="progress-detail">
        <div class="progress-pct" id="gen-progress-pct">0%</div>

        <!-- 进度条 -->
        <div class="generation-progress">
          <div class="generation-progress-fill" id="gen-progress-fill" style="width:0%;"></div>
        </div>

        <!-- 阶段步骤 -->
        <div class="generation-steps" id="gen-steps">
          <div class="generation-step">
            <div class="generation-step-icon" style="font-size:10px;width:28px;height:28px;">1</div>
            <div class="generation-step-label">AI写词</div>
          </div>
          <div class="generation-step">
            <div class="generation-step-icon" style="font-size:10px;width:28px;height:28px;">2</div>
            <div class="generation-step-label">AI谱曲</div>
          </div>
          <div class="generation-step">
            <div class="generation-step-icon" style="font-size:10px;width:28px;height:28px;">3</div>
            <div class="generation-step-label">完成</div>
          </div>
        </div>

        <!-- 阶段描述 -->
        <div class="progress-phase" id="gen-phase-text"></div>

        <!-- 取消按钮 -->
        <button class="cancel-generate-btn" id="cancel-generate-btn" style="display:none;">
          取消生成
        </button>
      </div>
    </div>
  `
}

function _renderResultSection() {
  const visible = !!_resultSong

  return /* html */ `
    <div class="create-preview-card" id="result-section" style="display:${visible ? '' : 'none'};margin-top:var(--space-6);">
      <div class="create-preview-title" style="display:flex;align-items:center;gap:var(--space-2);">
        <span style="width:16px;height:16px;display:inline-flex;color:var(--color-success);">${ICONS.check}</span>
        创作完成
      </div>

      <div class="result-card">
        <!-- 封面 -->
        <div class="result-cover" id="result-cover"
          style="background:linear-gradient(135deg,${_resultSong?.coverGradient || '#FF6B6B'},${_resultSong?.coverGradientEnd || '#FF8E53'});">
          <span class="result-cover-char" id="result-cover-char">
            ${_resultSong?.title?.charAt(0) || '♪'}
          </span>
        </div>

        <!-- 信息 -->
        <div class="result-info">
          <div class="result-title" id="result-title">${_escapeHTML(_resultSong?.title || '')}</div>
          <div class="result-meta">
            <span id="result-genre">${_escapeHTML(_resultSong?.genreName || '')}</span>
            <span class="result-meta-dot"></span>
            <span id="result-duration">${_resultSong?.duration ? formatDuration(_resultSong.duration) : '--'}</span>
          </div>
        </div>

        <!-- 操作按钮 -->
        <div class="result-actions">
          <button class="result-play-btn" id="result-play-btn" aria-label="立即播放">
            <span style="width:18px;height:18px;display:inline-flex;">${ICONS.playFill}</span>
            立即播放
          </button>
          <div class="result-secondary-actions">
            <button class="result-secondary-btn" id="result-download-btn" aria-label="下载">
              <span style="width:14px;height:14px;display:inline-flex;">${ICONS.download}</span>
              下载
            </button>
            <button class="result-secondary-btn" id="result-close-btn" aria-label="完成">
              <span style="width:14px;height:14px;display:inline-flex;">${ICONS.close}</span>
              完成
            </button>
          </div>
        </div>
      </div>
    </div>
  `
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

function _escapeAttr(str) {
  if (!str) return ''
  if (typeof str !== 'string') str = String(str)
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
