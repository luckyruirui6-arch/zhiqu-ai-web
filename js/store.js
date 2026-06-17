/**
 * 智曲AI Web — 响应式状态管理
 * 使用 localStorage 持久化，支持订阅通知
 */

// ============================================================
//  localStorage Key 常量
// ============================================================
const STORAGE_KEYS = {
  SONGS: 'zhiqu_songs',
  SETTINGS: 'zhiqu_settings',
  PROFILE: 'zhiqu_profile',
  DEEPSEEK_KEY: 'zhiqu_ds_key',
  MINIMAX_KEY: 'zhiqu_mm_key',
  PLAY_COUNT: 'zhiqu_play_count',
  PLAY_STATE: 'zhiqu_play_state'
}

// ============================================================
//  音乐风格
// ============================================================
export const GENRES = [
  { id: 1, name: '流行', solidColor: '#FF6B6B', gradientEnd: '#FF8E53', prompt: 'Chinese pop music' },
  { id: 2, name: '摇滚', solidColor: '#E84545', gradientEnd: '#903749', prompt: 'rock music' },
  { id: 3, name: '电子', solidColor: '#6C5CE7', gradientEnd: '#00CEC9', prompt: 'electronic music' },
  { id: 4, name: '古典', solidColor: '#2D3436', gradientEnd: '#636E72', prompt: 'classical music' },
  { id: 5, name: '爵士', solidColor: '#FDCB6E', gradientEnd: '#E17055', prompt: 'jazz music' },
  { id: 6, name: '民谣', solidColor: '#00B894', gradientEnd: '#55EFC4', prompt: 'Chinese folk music' },
  { id: 7, name: 'R&B', solidColor: '#A29BFE', gradientEnd: '#6C5CE7', prompt: 'R&B music' },
  { id: 8, name: '嘻哈', solidColor: '#FD79A8', gradientEnd: '#E84393', prompt: 'hip hop music' }
]

// ============================================================
//  情绪/氛围
// ============================================================
export const MOODS = [
  { id: 1, name: '快乐', prompt: 'happy and upbeat' },
  { id: 2, name: '悲伤', prompt: 'sad and melancholic' },
  { id: 3, name: '浪漫', prompt: 'romantic and tender' },
  { id: 4, name: '激动', prompt: 'exciting and energetic' },
  { id: 5, name: '平静', prompt: 'calm and peaceful' },
  { id: 6, name: '神秘', prompt: 'mysterious and dark' },
  { id: 7, name: '希望', prompt: 'hopeful and inspiring' },
  { id: 8, name: '回忆', prompt: 'nostalgic and dreamy' }
]

// ============================================================
//  乐器
// ============================================================
export const INSTRUMENTS = [
  { id: 'piano', name: '钢琴', prompt: 'piano' },
  { id: 'guitar', name: '吉他', prompt: 'guitar' },
  { id: 'drums', name: '鼓', prompt: 'drums' },
  { id: 'violin', name: '小提琴', prompt: 'violin' },
  { id: 'flute', name: '长笛', prompt: 'flute' },
  { id: 'bass', name: '贝斯', prompt: 'bass guitar' },
  { id: 'synthesizer', name: '合成器', prompt: 'synthesizer' },
  { id: 'voice', name: '人声', prompt: 'human voice' }
]

// ============================================================
//  灵感推荐
// ============================================================
export const INSPIRATIONS = [
  { id: 1, title: '星空下的思念', description: '轻柔的钢琴旋律，带着淡淡的忧伤' },
  { id: 2, title: '海边的日出', description: '温暖的吉他，海风般的节奏' },
  { id: 3, title: '燃烧的激情', description: '强烈的鼓点，充满力量的节奏' },
  { id: 4, title: '春日樱花', description: '清新的旋律，如花瓣飘落' }
]

// ============================================================
//  封面渐变调色板
// ============================================================
export const COVER_PALETTE = [
  { start: '#FF6B6B', end: '#FF8E53', name: '珊瑚橙' },
  { start: '#FDCB6E', end: '#E17055', name: '琥珀金' },
  { start: '#4FACFE', end: '#00F2FE', name: '海洋蓝' },
  { start: '#A29BFE', end: '#6C5CE7', name: '薰衣紫' },
  { start: '#00B894', end: '#55EFC4', name: '薄荷绿' },
  { start: '#FD79A8', end: '#E84393', name: '玫红' }
]

// ============================================================
//  内部状态
// ============================================================
const _state = {
  songs: [],
  currentSong: null,
  isPlaying: false,
  currentTime: 0,
  settings: _defaultSettings(),
  profile: _defaultProfile(),
  deepseekApiKey: '',
  minimaxApiKey: '',
  totalPlays: 0,
  currentRoute: 'home'
}

const _listeners = new Set()

// ============================================================
//  默认值
// ============================================================
function _defaultSettings() {
  return {
    soundEffect: true,
    autoPlay: false,
    loopMode: 'list',
    volume: 80,
    equalizer: 'flat',
    cacheEnabled: true,
    cacheLimit: 10 * 1024 * 1024
  }
}

function _defaultProfile() {
  return {
    avatar: '',
    nickname: '音乐创作者',
    bio: '用音符记录生活的美好'
  }
}

// ============================================================
//  localStorage 工具
// ============================================================
function _loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function _saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    console.warn(`[Store] 写入 localStorage 失败 (${key}):`, e)
  }
}

function _loadString(key, fallback = '') {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}

// ============================================================
//  初始化 — 从 localStorage 恢复
// ============================================================
_state.songs = _loadJSON(STORAGE_KEYS.SONGS, [])
_state.settings = _loadJSON(STORAGE_KEYS.SETTINGS, _defaultSettings())
_state.profile = _loadJSON(STORAGE_KEYS.PROFILE, _defaultProfile())
_state.deepseekApiKey = _loadString(STORAGE_KEYS.DEEPSEEK_KEY)
_state.minimaxApiKey = _loadString(STORAGE_KEYS.MINIMAX_KEY)
_state.totalPlays = _loadJSON(STORAGE_KEYS.PLAY_COUNT, 0)

// ============================================================
//  核心：getState / setState / subscribe
// ============================================================

/**
 * 获取当前全局状态（只读快照）
 */
export function getState() {
  return _state
}

/**
 * 设置状态并通知订阅者
 * @param {string} path - 点分隔路径，如 'isPlaying' 或 'settings.volume'
 * @param {*} value
 */
export function setState(path, value) {
  const keys = path.split('.')
  let obj = _state
  for (let i = 0; i < keys.length - 1; i++) {
    if (obj[keys[i]] === undefined) obj[keys[i]] = {}
    obj = obj[keys[i]]
  }
  obj[keys[keys.length - 1]] = value
  _notify(path)
}

/**
 * 订阅状态变化
 * @param {Function} callback - (path, state) => void
 * @returns {Function} unsubscribe
 */
export function subscribe(callback) {
  _listeners.add(callback)
  return () => _listeners.delete(callback)
}

function _notify(path) {
  for (const cb of _listeners) {
    try {
      cb(path, _state)
    } catch (e) {
      console.error('[Store] subscriber error:', e)
    }
  }
}

// ============================================================
//  歌曲 CRUD
// ============================================================

/**
 * 添加歌曲到列表头部并持久化
 */
export function addSong(song) {
  _state.songs.unshift(song)
  _saveJSON(STORAGE_KEYS.SONGS, _state.songs)
  _notify('songs')
  return song
}

/**
 * 删除歌曲
 */
export function removeSong(songId) {
  _state.songs = _state.songs.filter(s => s.id !== songId)
  _saveJSON(STORAGE_KEYS.SONGS, _state.songs)
  _notify('songs')
}

/**
 * 更新指定歌曲的字段
 */
export function updateSong(songId, updates) {
  const song = _state.songs.find(s => s.id === songId)
  if (!song) return null
  Object.assign(song, updates)
  _saveJSON(STORAGE_KEYS.SONGS, _state.songs)
  _notify('songs')
  return song
}

/**
 * 按 ID 查找歌曲
 */
export function getSongById(songId) {
  return _state.songs.find(s => s.id === songId) || null
}

// ============================================================
//  设置
// ============================================================

export function saveSettings(settings) {
  _state.settings = { ..._state.settings, ...settings }
  _saveJSON(STORAGE_KEYS.SETTINGS, _state.settings)
  _notify('settings')
}

export function loadSettings() {
  _state.settings = _loadJSON(STORAGE_KEYS.SETTINGS, _defaultSettings())
  return _state.settings
}

// ============================================================
//  用户资料
// ============================================================

export function saveProfile(profile) {
  _state.profile = { ..._state.profile, ...profile }
  _saveJSON(STORAGE_KEYS.PROFILE, _state.profile)
  _notify('profile')
}

export function loadProfile() {
  _state.profile = _loadJSON(STORAGE_KEYS.PROFILE, _defaultProfile())
  return _state.profile
}

// ============================================================
//  DeepSeek API Key
// ============================================================

export function saveDeepSeekKey(key) {
  _state.deepseekApiKey = key
  try { localStorage.setItem(STORAGE_KEYS.DEEPSEEK_KEY, key) } catch {}
  _notify('deepseekApiKey')
}

export function loadDeepSeekKey() {
  _state.deepseekApiKey = _loadString(STORAGE_KEYS.DEEPSEEK_KEY)
  return _state.deepseekApiKey
}

export function clearDeepSeekKey() {
  _state.deepseekApiKey = ''
  try { localStorage.removeItem(STORAGE_KEYS.DEEPSEEK_KEY) } catch {}
  _notify('deepseekApiKey')
}

// ============================================================
//  MiniMax API Key
// ============================================================

export function saveMinimaxKey(key) {
  _state.minimaxApiKey = key
  try { localStorage.setItem(STORAGE_KEYS.MINIMAX_KEY, key) } catch {}
  _notify('minimaxApiKey')
}

export function loadMinimaxKey() {
  _state.minimaxApiKey = _loadString(STORAGE_KEYS.MINIMAX_KEY)
  return _state.minimaxApiKey
}

export function clearMinimaxKey() {
  _state.minimaxApiKey = ''
  try { localStorage.removeItem(STORAGE_KEYS.MINIMAX_KEY) } catch {}
  _notify('minimaxApiKey')
}

// ============================================================
//  播放计数
// ============================================================

export function incrementPlayCount() {
  _state.totalPlays = (typeof _state.totalPlays === 'number' ? _state.totalPlays : 0) + 1
  _saveJSON(STORAGE_KEYS.PLAY_COUNT, _state.totalPlays)
  _notify('totalPlays')
  return _state.totalPlays
}

export function loadPlayCount() {
  _state.totalPlays = _loadJSON(STORAGE_KEYS.PLAY_COUNT, 0)
  return _state.totalPlays
}

// ============================================================
//  播放状态持久化（刷新后恢复）
// ============================================================

/**
 * 保存当前播放状态到 localStorage
 * @param {string|null} songId - 当前歌曲 ID
 */
export function savePlayState(songId) {
  _saveJSON(STORAGE_KEYS.PLAY_STATE, { songId, timestamp: Date.now() })
}

/**
 * 恢复播放状态
 * @returns {{ songId: string|null } | null}
 */
export function loadPlayState() {
  return _loadJSON(STORAGE_KEYS.PLAY_STATE, null)
}

// ============================================================
//  封面颜色工具
// ============================================================

/**
 * 从调色板中随机取一组封面渐变色
 */
export function randomCoverColor() {
  const idx = Math.floor(Math.random() * COVER_PALETTE.length)
  return { ...COVER_PALETTE[idx] }
}

/**
 * 根据歌曲的 coverGradient / coverGradientEnd 自动解析出渐变起止色
 * 逻辑与小程序版一致
 */
export function resolveCoverColors(coverGradient, coverGradientEnd) {
  if (coverGradientEnd) {
    return { start: coverGradient || '#8E8E93', end: coverGradientEnd }
  }

  const OLD_TO_NEW = {
    '#FFE8E0': { start: '#FF6B6B', end: '#FF8E53' },
    '#E0E8F0': { start: '#E84545', end: '#903749' },
    '#E8F0E0': { start: '#6C5CE7', end: '#00CEC9' },
    '#F0E0E8': { start: '#2D3436', end: '#636E72' },
    '#F0E8D8': { start: '#FDCB6E', end: '#E17055' },
    '#E0F0E8': { start: '#00B894', end: '#55EFC4' },
    '#F0E8F0': { start: '#A29BFE', end: '#6C5CE7' },
    '#F0E8E0': { start: '#FD79A8', end: '#E84393' },
    '#DED9D0': null,
    '#EBE7E0': null
  }

  if (coverGradient && OLD_TO_NEW[coverGradient.toUpperCase()] !== undefined) {
    const mapped = OLD_TO_NEW[coverGradient.toUpperCase()]
    if (mapped) return mapped
    return randomCoverColor()
  }

  if (coverGradient) {
    const upper = coverGradient.toUpperCase()
    for (const g of GENRES) {
      if (g.solidColor.toUpperCase() === upper && g.gradientEnd) {
        return { start: g.solidColor, end: g.gradientEnd }
      }
    }
    return { start: coverGradient, end: _darken(coverGradient, 0.35) }
  }

  return randomCoverColor()
}

/**
 * 将十六进制颜色加深指定比例
 */
function _darken(hex, amount) {
  if (!hex || hex.length < 7) return '#636366'
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const dr = Math.round(r * (1 - amount))
  const dg = Math.round(g * (1 - amount))
  const db = Math.round(b * (1 - amount))
  return '#' + [dr, dg, db].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')
}

// ============================================================
//  IndexedDB 音频缓存
//  MiniMax 音频 URL 24 小时后过期，缓存到本地 IndexedDB
// ============================================================

const AUDIO_CACHE_DB = 'zhiqu_audio_cache'
const AUDIO_CACHE_STORE = 'audio_blobs'
const AUDIO_CACHE_EXPIRY = 7 * 24 * 60 * 60 * 1000 // 7 天

function openAudioCacheDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(AUDIO_CACHE_DB, 1)
    request.onupgradeneeded = (e) => {
      const db = e.target.result
      if (!db.objectStoreNames.contains(AUDIO_CACHE_STORE)) {
        db.createObjectStore(AUDIO_CACHE_STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/**
 * 将音频 URL 的内容下载并缓存到 IndexedDB
 * @param {string} songId
 * @param {string} audioUrl
 */
export async function cacheAudioForSong(songId, audioUrl) {
  if (!songId || !audioUrl) return
  try {
    const db = await openAudioCacheDB()
    // 先检查是否已有缓存
    const existing = await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_CACHE_STORE, 'readonly')
      const store = tx.objectStore(AUDIO_CACHE_STORE)
      const req = store.get(songId)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    if (existing && Date.now() - existing.timestamp < AUDIO_CACHE_EXPIRY) {
      db.close()
      return // 已有有效缓存
    }

    // 下载音频
    const response = await fetch(audioUrl)
    if (!response.ok) {
      db.close()
      return
    }
    const blob = await response.blob()

    // 存入 IndexedDB
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_CACHE_STORE, 'readwrite')
      const store = tx.objectStore(AUDIO_CACHE_STORE)
      const req = store.put({ blob, timestamp: Date.now(), url: audioUrl }, songId)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
    db.close()
  } catch (e) {
    console.warn('[Store] 缓存音频失败:', e)
  }
}

/**
 * 获取缓存的音频 Blob URL
 * @param {string} songId
 * @returns {string|null} blob URL 或 null
 */
export async function getCachedAudioUrl(songId) {
  if (!songId) return null
  try {
    const db = await openAudioCacheDB()
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_CACHE_STORE, 'readonly')
      const store = tx.objectStore(AUDIO_CACHE_STORE)
      const req = store.get(songId)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (!record || Date.now() - record.timestamp > AUDIO_CACHE_EXPIRY) return null
    return URL.createObjectURL(record.blob)
  } catch (e) {
    console.warn('[Store] 获取缓存音频失败:', e)
    return null
  }
}

/**
 * 删除缓存的音频
 * @param {string} songId
 */
export async function deleteCachedAudio(songId) {
  if (!songId) return
  try {
    const db = await openAudioCacheDB()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_CACHE_STORE, 'readwrite')
      const store = tx.objectStore(AUDIO_CACHE_STORE)
      const req = store.delete(songId)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
    db.close()
  } catch (e) {
    console.warn('[Store] 删除缓存音频失败:', e)
  }
}

// ============================================================
//  通用工具函数
// ============================================================

/**
 * 将秒级时长格式化为 m:ss
 */
export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '0:00'
  const s = Math.floor(Number(seconds))
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

/**
 * 解析歌词文本（段落结构识别）
 * 逻辑与小程序版一致
 *
 * 返回 { lines, sections }
 *   - lines: 所有行，含 isSection 标记和 sectionType
 *   - sections: 段落标记列表
 */
export function parseLyricSections(rawText) {
  if (!rawText || typeof rawText !== 'string') return { lines: [], sections: [] }

  const LRC_TIMESTAMP = /^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/m

  const SECTION_REGEX = /^\[(前奏|间奏|尾奏|主歌|副歌|桥段|导歌|前|间|尾|过门|过渡|intro|interlude|outro|verse|chorus|bridge|prelude|pre-chorus|hook|refrain|イントロ|間奏|アウトロ|サビ|ブリッジ|インスト|인트로|간주|아웃트로|후렴|브릿지|전주|후주)\s*\d*\s*\]$/i

  const rawLines = rawText
    .split('\n')
    .map(line => line.trim())
    .map(line => line.replace(LRC_TIMESTAMP, ''))
    .filter(line => line.length > 0)

  const lines = []
  const sections = []

  for (const text of rawLines) {
    const isSection = SECTION_REGEX.test(text)
    const lineIndex = lines.length

    let sectionType = null
    if (isSection) {
      const lower = text.toLowerCase().replace(/[\[\]]/g, '')
      if (/前奏|^intro|^prelude|^イントロ|^전주|^前/.test(lower)) sectionType = 'prelude'
      else if (/尾奏|^outro|尾$|アウトロ|아웃트로|후주/.test(lower)) sectionType = 'outro'
      else if (/间奏|interlude|过门|过渡|間奏|간주|インスト/.test(lower)) sectionType = 'interlude'
      else if (/主歌|^verse/.test(lower)) sectionType = 'verse'
      else if (/副歌|^chorus|^hook|^refrain|サビ|후렴/.test(lower)) sectionType = 'chorus'
      else if (/桥段|^bridge|ブリッジ|브릿지/.test(lower)) sectionType = 'bridge'
      else sectionType = 'interlude'

      sections.push({ type: sectionType, raw: text, lineIndex })
    }

    lines.push({ text, isSection, sectionType })
  }

  return { lines, sections }
}
