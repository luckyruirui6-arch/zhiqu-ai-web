/**
 * 智曲AI Web — API 请求层
 *
 * DeepSeek（AI 写词） + MiniMax（AI 谱曲）
 * 使用 fetch() 替代 wx.request
 *
 * CORS 处理：
 *   - 本地开发 (localhost / 127.0.0.1 / 192.168.x.x)：
 *     直接调用远程 API，需安装浏览器 CORS 插件（如 "Allow CORS"）
 *   - 生产环境（Vercel 部署）：
 *     通过 Vercel rewrites 代理，路径前缀 /api/deepseek/、/api/minimax/
 *     对应 vercel.json 中的 rewrites 配置
 */

import {
  loadDeepSeekKey,
  loadMinimaxKey
} from './store.js'

// ============================================================
//  环境检测
// ============================================================
const isDev = (() => {
  try {
    const host = location.hostname || ''
    return host === '' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.')
  } catch { return false }
})()

// ============================================================
//  API 端点配置
// ============================================================
// 生产环境使用相对路径，由 Vercel rewrites 代理到远程 API
const DEEPSEEK_URL = isDev
  ? 'https://api.deepseek.com/chat/completions'
  : '/api/deepseek/chat/completions'

const MINIMAX_URL = isDev
  ? 'https://api.minimaxi.com/v1/music_generation'
  : '/api/minimax/v1/music_generation'

const MINIMAX_MODEL = 'music-2.6-free'

// ============================================================
//  API Key 格式验证
// ============================================================

/**
 * 验证 API Key 格式
 * - DeepSeek: 以 "sk-" 开头，总长度 >= 30 字符
 * - MiniMax: 长度 >= 30 字符（通常为 JWT 格式 eyJ... 或 sk- 前缀）
 */
function validateApiKey(key, provider) {
  if (!key || typeof key !== 'string' || !key.trim()) {
    return { valid: false, message: `请在设置中配置 ${provider} API Key` }
  }
  const trimmed = key.trim()
  if (provider === 'DeepSeek') {
    if (!trimmed.startsWith('sk-')) {
      return { valid: false, message: `DeepSeek API Key 格式无效，应以 "sk-" 开头` }
    }
    if (trimmed.length < 30) {
      return { valid: false, message: `DeepSeek API Key 格式无效（长度不足）` }
    }
  }
  if (provider === 'MiniMax') {
    if (trimmed.length < 30) {
      return { valid: false, message: `MiniMax API Key 格式无效（长度不足）` }
    }
  }
  return { valid: true, key: trimmed }
}

// ============================================================
//  Debug 日志（仅开发模式）
// ============================================================
function logRequest(label, url, body) {
  if (!isDev) return
  const sanitized = { ...body }
  // 脱敏：不打印完整 API Key
  if (sanitized.messages) {
    sanitized.messages = sanitized.messages.map(m => ({
      role: m.role,
      content: typeof m.content === 'string' ? m.content.slice(0, 80) + '…' : m.content
    }))
  }
  if (sanitized.lyrics) sanitized.lyrics = sanitized.lyrics.slice(0, 50) + '…'
  if (sanitized.prompt) sanitized.prompt = sanitized.prompt.slice(0, 80) + '…'
  console.log(`[API] → ${label}`, url, sanitized)
}

function logResponse(label, status, data) {
  if (!isDev) return
  const preview = typeof data === 'object' ? JSON.stringify(data).slice(0, 300) : String(data).slice(0, 300)
  console.log(`[API] ← ${label}  ${status}`, preview)
}

// ============================================================
//  错误信息中英文映射
// ============================================================
const ERROR_MAP = {
  // DeepSeek
  'invalid authentication': 'DeepSeek API Key 无效，请在设置中更新',
  'invalid token': 'DeepSeek API Key 无效，请在设置中更新',
  'token expired': 'DeepSeek API Key 已过期，请在设置中更新',
  'insufficient balance': 'DeepSeek 账户余额不足',
  'exceeded current quota': 'DeepSeek 免费额度已用完',

  // MiniMax
  'no available credits': 'MiniMax 账户余额不足，请前往 platform.minimaxi.com 充值',
  'insufficient credits': 'MiniMax 账户余额不足',
  'invalid api key': 'MiniMax API Key 无效，请在设置中更新',
  'unauthorized': 'MiniMax API Key 无效或已过期'
}

/**
 * MiniMax 业务错误码 → 中文提示
 */
const MINIMAX_ERROR_MAP = {
  1002: '请求过于频繁，请稍后再试',
  1004: 'MiniMax API Key 无效，请在设置中更新',
  1008: 'MiniMax 账户余额不足，请登录 platform.minimaxi.com 充值',
  1026: '歌词内容涉及敏感词，请修改后重试',
  2013: '请求参数有误，请检查输入',
  2049: '无效的 API Key'
}

/**
 * 将英文错误信息转化为中文
 */
function translateError(rawMessage) {
  if (!rawMessage) return null
  const lower = rawMessage.toLowerCase().trim()
  for (const [pattern, chinese] of Object.entries(ERROR_MAP)) {
    if (lower.includes(pattern)) return chinese
  }
  return null
}

// ============================================================
//  基础请求层
// ============================================================

/**
 * 通用 fetch 封装
 * @param {string} url
 * @param {object} options - { method, headers, body, timeout, label }
 */
async function httpRequest(url, options = {}) {
  const { method = 'GET', headers = {}, body, timeout = 30000, label = 'API' } = options

  logRequest(label, url, body)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  try {
    const fetchOpts = {
      method,
      headers,
      signal: controller.signal
    }
    if (body && method !== 'GET') {
      fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body)
    }

    const res = await fetch(url, fetchOpts)
    clearTimeout(timer)

    let data
    const contentType = res.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      data = await res.json()
    } else {
      data = await res.text()
      try { data = JSON.parse(data) } catch {}
    }

    logResponse(label, res.status, data)

    if (res.status >= 200 && res.status < 300) {
      return data
    }

    // 错误处理
    if (res.status === 401 || res.status === 403) {
      const msg = translateError(data?.message) || 'API Key 无效或已过期，请在设置中更新'
      throw { code: res.status, message: msg }
    }
    if (res.status === 429) {
      const msg = translateError(data?.message) || '请求过于频繁，请稍后再试'
      throw { code: 429, message: msg }
    }
    if (res.status >= 500) {
      const msg = translateError(data?.message) || `服务器繁忙(${res.status})，请稍后重试`
      throw { code: res.status, message: msg }
    }
    if (res.status === 404) {
      throw { code: 404, message: '任务不存在' }
    }

    const raw = data?.message || data?.error || ''
    const msg = translateError(raw) || raw || '请求失败'
    throw { code: res.status, message: msg }
  } catch (error) {
    clearTimeout(timer)
    if (error.name === 'AbortError') {
      throw { code: -1, message: '请求超时，请检查网络后重试' }
    }
    if (error.code !== undefined) throw error
    throw { code: -1, message: '网络连接失败，请检查网络后重试', detail: error }
  }
}

/**
 * 带重试的网络请求
 * @param {string} url
 * @param {object} options - 传给 httpRequest 的选项
 * @param {number} maxRetries
 */
export async function requestWithRetry(url, options, maxRetries = 2) {
  let attempt = 0

  const tryRequest = async () => {
    try {
      return await httpRequest(url, options)
    } catch (error) {
      attempt++
      if (attempt <= maxRetries && (error.code === -1 || error.code >= 500)) {
        const delay = Math.pow(2, attempt) * 2000
        await new Promise(r => setTimeout(r, delay))
        return tryRequest()
      }
      throw error
    }
  }

  return tryRequest()
}

// ============================================================
//  歌词工具函数
// ============================================================

/**
 * 去除歌词中的 LRC 时间标记 [mm:ss.xx]
 * MiniMax 不识别时间戳，传过去会导致把数字唱出来
 */
export function stripLrcTimestamps(lyrics) {
  if (!lyrics || typeof lyrics !== 'string') return lyrics
  return lyrics.replace(/^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/gm, '')
}

// ============================================================
//  Part 1: DeepSeek — AI 歌词生成
// ============================================================

/**
 * 构建 DeepSeek 歌词生成的 System Prompt
 * @param {string} language - 'zh'=中文 | 'en'=英文 | 'ja'=日语 | 'ko'=韩语
 */
export function buildLyricsSystemPrompt(language = 'zh') {
  if (language === 'en') {
    return `You are a professional English songwriter, skilled in pop, rock, R&B, hip-hop, folk, and all major genres.

Create lyrics based on the user's creative inspiration.

## Output Format (strict JSON only)
Return ONLY valid JSON with no extra text:
{
  "title": "Song Title (under 10 words)",
  "lyrics": "Complete lyrics with structure markers like [Intro], [Verse 1], [Chorus], [Verse 2], [Chorus], [Bridge], [Chorus], [Outro]. One line per sentence, blank lines between sections. About 16-32 lines. Do NOT add timestamps to markers."
}

## Requirements
1. Title should be catchy and concise, 3-8 words ideal
2. Lyrics need a clear narrative or emotional arc
3. Chorus must be memorable and singable
4. Language should feel natural, avoid forced rhymes
5. Must output valid JSON format ONLY
6. Structure markers like [Intro], [Chorus] should be plain text, no timestamps`
  }

  if (language === 'ja') {
    return `あなたはプロの日本語の作詞家です。J-POP、バラード、ロック、R&B、ヒップホップなど全ジャンルに精通しています。

ユーザーのインスピレーションに基づいて日本語の歌詞を作成してください。

## 出力形式（厳密にJSONのみ）
余計なテキストを含めず、有効なJSONのみを返してください：
{
  "title": "曲のタイトル（10文字以内）",
  "lyrics": "[イントロ]、[Verse 1]、[サビ]、[Verse 2]、[サビ]、[ブリッジ]、[サビ]、[アウトロ]などの構成マーカーを含む完全な歌詞。1行1フレーズ、セクション間は空行。約16-32行。マーカーにタイムスタンプを付けないでください。"
}

## 作成要件
1. タイトルはキャッチーで簡潔に、3-8文字程度
2. 歌詞には明確なストーリー性や感情の起伏があること
3. サビは記憶に残り、歌いやすいこと
4. 自然な日本語表現、無理な韻踏みは避ける
5. 必ずJSON形式のみで出力
6. [イントロ]、[サビ]などの構成マーカーはプレーンテキスト、タイムスタンプなし`
  }

  if (language === 'ko') {
    return `당신은 전문 한국어 작사가입니다. K-POP, 발라드, 록, R&B, 힙합 등 모든 주요 장르에 능통합니다.

사용자의 영감을 바탕으로 한국어 가사를 작성해 주세요.

## 출력 형식 (엄격하게 JSON만)
여분 텍스트 없이 유효한 JSON만 반환하세요:
{
  "title": "노래 제목 (10자 이내)",
  "lyrics": "[인트로], [Verse 1], [후렴], [Verse 2], [후렴], [브릿지], [후렴], [아웃트로] 등 구조 마커가 포함된 완전한 가사. 한 줄에 한 문장, 섹션 사이 빈 줄. 약 16-32행. 마커에 타임스탬프 추가 금지."
}

## 작성 요구사항
1. 제목은 간결하고 기억에 남게, 3-8자 이상
2. 가사는 명확한 서사나 감정선을 가질 것
3. 후렴은 기억에 남고 부르기 쉬워야 함
4. 자연스러운 한국어 표현, 억지 라임 피하기
5. 반드시 JSON 형식만 출력
6. [인트로], [후렴] 등 구조 마커는 일반 텍스트로, 타임스탬프 없음`
  }

  // 默认中文 prompt
  return `你是一位专业的中文歌词创作人，精通华语流行、民谣、摇滚、R&B、嘻哈等所有主流风格。

你需要根据用户的灵感描述，创作一首结构完整的中文歌词。

## 输出格式（严格遵循）

以 JSON 格式返回，不要包含任何额外文字：

{
  "title": "歌曲标题（10字以内）",
  "lyrics": "完整歌词，包含 [前奏]、[主歌1]、[副歌]、[主歌2]、[副歌]、[桥段]、[副歌]、[尾奏] 等结构标记。每行一句，段落间空一行。共需约 16-32 行。结构标记不要加时间戳。"
}

## 创作要求
1. 标题简洁有力，3-8个汉字为佳
2. 歌词要有清晰的叙事线或情感线
3. 副歌要有记忆点，朗朗上口
4. 语言要自然流畅，避免生僻词堆砌
5. 必须严格输出 JSON 格式
6. 结构标记如 [前奏]、[副歌] 不要加时间戳，只需纯文本标记`
}

/**
 * 调用 DeepSeek 生成歌词
 *
 * @param {string} prompt - 歌词主题/灵感描述
 * @param {object} [opts] - 可选参数
 * @param {string} [opts.language='zh'] - 'zh'=中文 | 'en'=英文 | 'ja'=日语 | 'ko'=韩语
 * @returns {{ title: string, lyrics: string }}
 */
export async function generateLyrics(prompt, opts = {}) {
  const { language = 'zh' } = opts

  if (!navigator.onLine) throw { code: -2, message: '当前无网络连接，请检查网络设置' }
  if (!prompt || !prompt.trim()) throw { code: -3, message: '请输入歌词主题描述' }

  const rawKey = loadDeepSeekKey()
  const keyResult = validateApiKey(rawKey, 'DeepSeek')
  if (!keyResult.valid) throw { code: 401, message: keyResult.message }
  const apiKey = keyResult.key

  try {
    let userPrompt
    if (language === 'en') {
      userPrompt = `Please write an English song lyric based on this inspiration: ${prompt.trim()}`
    } else if (language === 'ja') {
      userPrompt = `以下のインスピレーションに基づいて日本語の歌詞を書いてください：${prompt.trim()}`
    } else if (language === 'ko') {
      userPrompt = `다음 영감을 바탕으로 한국어 가사를 작성해 주세요: ${prompt.trim()}`
    } else {
      userPrompt = `请根据以下灵感写一首中文歌词：${prompt.trim()}`
    }

    const response = await httpRequest(DEEPSEEK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: {
        model: 'deepseek-v4-pro',
        messages: [
          { role: 'system', content: buildLyricsSystemPrompt(language) },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.85,
        max_tokens: 4096,
        response_format: { type: 'json_object' }
      },
      timeout: 30000,
      label: 'DeepSeek'
    })

    const choice = response.choices?.[0] || {}
    const rawContent = choice.message?.content || ''

    if (choice.finish_reason === 'length') {
      throw { code: -4, message: '歌词较长，生成被截断，请重试' }
    }

    const parsed = JSON.parse(rawContent)

    if (!parsed.title || !parsed.lyrics) {
      throw { code: -4, message: 'AI 生成的歌词格式异常，请重试' }
    }

    return {
      title: parsed.title.trim(),
      lyrics: parsed.lyrics.trim()
    }
  } catch (error) {
    if (error.code === 401 || error.code === 403) {
      throw { code: 401, message: 'DeepSeek API Key 无效，请在设置中更新' }
    }
    if (error instanceof SyntaxError) {
      throw { code: -4, message: '歌词生成格式异常，请重试' }
    }
    throw error
  }
}

// ============================================================
//  Part 2: MiniMax — AI 音乐生成
// ============================================================

/**
 * 构建 MiniMax 请求体
 */
function buildMinimaxBody(lyrics, prompt, isInstrumental) {
  const body = {
    model: MINIMAX_MODEL,
    output_format: 'url',
    audio_setting: {
      sample_rate: 44100,
      bitrate: 256000,
      format: 'mp3'
    }
  }
  if (isInstrumental) {
    body.prompt = prompt || 'instrumental music, beautiful melody'
    body.is_instrumental = true
  } else {
    body.lyrics = stripLrcTimestamps(lyrics.trim())
    if (prompt && prompt.trim()) body.prompt = prompt.trim()
  }
  return body
}

/**
 * 解析 MiniMax 响应
 * 兼容多种返回格式：
 *   - 标准格式: { data: { status, audio }, extra_info: { ... } }
 *   - file_id 格式: { data: { status, file_id } }
 *   - audio_url 格式: { data: { audio_url } }
 *   - resp_data 格式: { resp_data: { audio_url } }
 *   - 顶层格式: { audio_url, file_id, resource_id }
 */
export function parseMinimaxResponse(response) {
  const baseResp = response.base_resp || {}
  if (baseResp.status_code && baseResp.status_code !== 0) {
    const msg = MINIMAX_ERROR_MAP[baseResp.status_code] || baseResp.status_msg || '生成失败'
    throw { code: baseResp.status_code, message: msg }
  }

  // --- 提取音频 URL（尝试多种字段名） ---
  const audioData = response.data || {}
  const respData = response.resp_data || {}
  const extraInfo = response.extra_info || audioData.extra_info || {}

  let audioUrl = audioData.audio
    || audioData.audio_url
    || audioData.file_id
    || respData.audio_url
    || respData.audio
    || response.audio_url
    || response.file_id
    || response.resource_id
    || ''

  // 如果 file_id 存在但非完整 URL，构造下载 URL
  if (audioUrl && !audioUrl.startsWith('http') && audioUrl.length < 200) {
    // file_id 格式 — 需要通过 MiniMax 的文件 API 获取实际 URL
    // 尝试拼接 MiniMax 文件下载 URL
    audioUrl = `https://file.minimaxi.com/v1/files/retrieve?file_id=${encodeURIComponent(audioUrl)}`
  }

  // --- 检查状态（兼容多种状态字段） ---
  const status = audioData.status ?? audioData.state ?? respData.status ?? null
  if (status !== null && status !== 2 && status !== 'success' && status !== 'completed') {
    // 如果有音频 URL 但状态非标准，仍然返回（某些 API 版本不返回 status）
    if (!audioUrl) {
      throw { code: -5, message: '音乐生成未完成，请重试' }
    }
  }

  if (!audioUrl) throw { code: -5, message: '未获取到音频文件' }

  // --- 提取时长（兼容多种字段） ---
  const duration = extraInfo.music_duration
    || extraInfo.duration
    || audioData.duration
    || response.duration
    || 0

  const sampleRate = extraInfo.music_sample_rate
    || extraInfo.sample_rate
    || audioData.sample_rate
    || 44100

  const bitrate = extraInfo.bitrate
    || audioData.bitrate
    || 256000

  const channels = extraInfo.music_channel
    || extraInfo.channels
    || audioData.channels
    || 2

  return {
    url: audioUrl,
    duration,
    model: MINIMAX_MODEL,
    sampleRate,
    bitrate,
    channels
  }
}

/**
 * MiniMax 歌曲生成（同步返回音频 URL）
 */
export async function generateSongWithMinimax(lyrics, prompt = '', _title = '') {
  if (!navigator.onLine) throw { code: -2, message: '当前无网络连接' }
  if (!lyrics || !lyrics.trim()) throw { code: -3, message: '请输入歌词' }

  const rawKey = loadMinimaxKey()
  const keyResult = validateApiKey(rawKey, 'MiniMax')
  if (!keyResult.valid) throw { code: 401, message: keyResult.message }
  const apiKey = keyResult.key

  const response = await requestWithRetry(
    MINIMAX_URL,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: buildMinimaxBody(lyrics, prompt, false),
      timeout: 90000,
      label: 'MiniMax'
    }
  )
  return parseMinimaxResponse(response)
}

/**
 * MiniMax 纯音乐生成（同步返回音频 URL）
 */
export async function generateInstrumentalWithMinimax(prompt = '', _title = '') {
  if (!navigator.onLine) throw { code: -2, message: '当前无网络连接' }
  if (!prompt || !prompt.trim()) throw { code: -3, message: '请输入风格描述' }

  const rawKey = loadMinimaxKey()
  const keyResult = validateApiKey(rawKey, 'MiniMax')
  if (!keyResult.valid) throw { code: 401, message: keyResult.message }
  const apiKey = keyResult.key

  const response = await requestWithRetry(
    MINIMAX_URL,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: buildMinimaxBody('', prompt, true),
      timeout: 90000,
      label: 'MiniMax'
    }
  )
  return parseMinimaxResponse(response)
}
