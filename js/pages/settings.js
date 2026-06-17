/**
 * 智曲AI Web — Settings / 设置页面
 *
 * 功能：
 *   - DeepSeek / MiniMax API Key 管理（密码切换、保存、确认清除）
 *   - 播放模式与音量设置
 *   - 关于与反馈入口
 */

import {
  loadDeepSeekKey, saveDeepSeekKey, clearDeepSeekKey,
  loadMinimaxKey, saveMinimaxKey, clearMinimaxKey,
  loadSettings, saveSettings, getState
} from '../store.js'
import { icon } from '../app.js'
import { generateLyrics } from '../api.js'

// ============================================================
//  内部状态
// ============================================================

let _container = null
let _state = null
let _app = null

// API Key 输入暂存
let _dsKeyInput = ''
let _mmKeyInput = ''

// 密码可见性
let _dsVisible = false
let _mmVisible = false

// 循环模式选项
const LOOP_MODES = [
  { value: 'list', label: '列表循环' },
  { value: 'single', label: '单曲循环' },
  { value: 'order', label: '顺序播放' }
]

// 事件处理器引用
let _handlerClick = null
let _handlerVolumeInput = null
let _handlerDsKeydown = null
let _handlerMmKeydown = null

// ============================================================
//  render() — 返回 HTML 字符串
// ============================================================

export function render(state) {
  _state = state

  const settings = state.settings || {}
  const dsKey = state.deepseekApiKey || ''
  const mmKey = state.minimaxApiKey || ''
  _dsKeyInput = dsKey
  _mmKeyInput = mmKey
  _dsVisible = false
  _mmVisible = false

  const loopMode = settings.loopMode || 'list'
  const volume = settings.volume !== undefined ? settings.volume : 80

  return /* html */ `
    ${_renderStyles()}
    <div class="settings-page" id="settings-page-root">

      ${_renderHeader()}

      <div class="settings-group">
        <div class="settings-group-title">AI 服务</div>
        ${_renderApiKeyBlock('DeepSeek', 'ds', dsKey, '用于 AI 写词功能')}
        ${_renderApiKeyBlock('MiniMax', 'mm', mmKey, '用于 AI 音乐生成')}
      </div>

      <div class="settings-group">
        <div class="settings-group-title">播放</div>
        ${_renderPlaybackSection(loopMode, volume)}
      </div>

      <div class="settings-group">
        <div class="settings-group-title">其他</div>
        ${_renderOtherSection()}
      </div>

      <div class="settings-footer">智曲AI v1.0.0</div>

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

  // 事件委托 — 点击
  _handlerClick = (e) => _handleClick(e)
  container.addEventListener('click', _handlerClick)

  // 音量滑块实时更新
  const volumeSlider = container.querySelector('#volume-slider')
  if (volumeSlider) {
    _handlerVolumeInput = (e) => _handleVolumeChange(e.target.value)
    volumeSlider.addEventListener('input', _handlerVolumeInput)
  }

  // API Key 输入框回车保存
  const dsInput = container.querySelector('#ds-key-input')
  if (dsInput) {
    _handlerDsKeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); _saveApiKey('ds') }
    }
    dsInput.addEventListener('keydown', _handlerDsKeydown)
  }

  const mmInput = container.querySelector('#mm-key-input')
  if (mmInput) {
    _handlerMmKeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); _saveApiKey('mm') }
    }
    mmInput.addEventListener('keydown', _handlerMmKeydown)
  }
}

// ============================================================
//  unmount() — 清理事件监听器
// ============================================================

export function unmount() {
  if (_handlerClick && _container) {
    _container.removeEventListener('click', _handlerClick)
  }

  if (_handlerVolumeInput) {
    const volumeSlider = _container?.querySelector('#volume-slider')
    if (volumeSlider) volumeSlider.removeEventListener('input', _handlerVolumeInput)
  }

  if (_handlerDsKeydown) {
    const dsInput = _container?.querySelector('#ds-key-input')
    if (dsInput) dsInput.removeEventListener('keydown', _handlerDsKeydown)
  }

  if (_handlerMmKeydown) {
    const mmInput = _container?.querySelector('#mm-key-input')
    if (mmInput) mmInput.removeEventListener('keydown', _handlerMmKeydown)
  }

  _handlerClick = null
  _handlerVolumeInput = null
  _handlerDsKeydown = null
  _handlerMmKeydown = null
  _container = null
  _state = null
  _app = null
}

// ============================================================
//  样式
// ============================================================

function _renderStyles() {
  return /* html */ `
    <style>
      .settings-page {
        padding: var(--space-8) var(--space-6);
        max-width: 640px;
        margin: 0 auto;
      }

      /* Header */
      .settings-header {
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        margin-bottom: var(--space-8);
      }

      .settings-back-btn {
        position: absolute;
        left: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border-radius: var(--radius-md);
        background: var(--color-surface);
        color: var(--color-text-secondary);
        border: 1px solid var(--color-border);
        cursor: pointer;
        transition: all var(--transition-fast);
      }

      .settings-back-btn:hover {
        background: var(--color-surface-hover);
        color: var(--color-text-primary);
      }

      .settings-back-btn svg { width: 20px; height: 20px; }

      .settings-title {
        font-size: var(--text-2xl);
        font-weight: 800;
        letter-spacing: var(--tracking-tight);
        color: var(--color-text-primary);
      }

      /* Group */
      .settings-group {
        background: var(--color-surface);
        border-radius: var(--radius-xl);
        padding: var(--space-5) var(--space-6);
        margin-bottom: var(--space-5);
        border: 1px solid var(--color-border-light);
      }

      .settings-group-title {
        font-size: var(--text-xs);
        font-weight: 700;
        color: var(--color-text-tertiary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: var(--space-4);
        padding-bottom: var(--space-3);
        border-bottom: 1px solid var(--color-border-light);
      }

      /* API Key Block */
      .apikey-block {
        padding: var(--space-4) 0;
      }

      .apikey-block + .apikey-block {
        border-top: 1px solid var(--color-border-light);
      }

      .apikey-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--space-1);
      }

      .apikey-label {
        font-size: var(--text-sm);
        font-weight: 600;
        color: var(--color-text-primary);
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }

      .apikey-status-icon {
        width: 16px;
        height: 16px;
        flex-shrink: 0;
      }

      .apikey-status-icon.configured { color: var(--color-success); }
      .apikey-status-icon.empty { color: var(--color-danger); }

      .apikey-hint {
        font-size: var(--text-2xs);
        color: var(--color-text-tertiary);
        margin-bottom: var(--space-3);
      }

      .apikey-input-row {
        display: flex;
        gap: var(--space-2);
        margin-bottom: var(--space-2);
      }

      .apikey-input-wrapper {
        flex: 1;
        position: relative;
      }

      .apikey-input {
        width: 100%;
        padding: var(--space-3) var(--space-4);
        padding-right: 40px;
        border-radius: var(--radius-md);
        border: 1px solid var(--color-border);
        background: var(--color-bg);
        font-size: var(--text-sm);
        font-family: var(--font-mono);
        color: var(--color-text-primary);
        outline: none;
        transition: border-color var(--transition-fast);
        box-sizing: border-box;
      }

      .apikey-input:focus {
        border-color: var(--color-accent);
        box-shadow: 0 0 0 3px var(--color-accent-glow);
      }

      .apikey-input::placeholder {
        color: var(--color-text-tertiary);
        font-family: var(--font-sans);
        font-size: var(--text-xs);
      }

      .apikey-toggle-vis {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        width: 28px;
        height: 28px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: none;
        border: none;
        color: var(--color-text-tertiary);
        cursor: pointer;
        padding: 0;
        border-radius: var(--radius-sm);
        transition: color var(--transition-fast);
      }

      .apikey-toggle-vis:hover { color: var(--color-text-secondary); }
      .apikey-toggle-vis svg { width: 16px; height: 16px; }

      .apikey-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-1);
        padding: var(--space-2) var(--space-4);
        border-radius: var(--radius-md);
        font-size: var(--text-xs);
        font-weight: 600;
        cursor: pointer;
        border: none;
        transition: all var(--transition-fast);
        white-space: nowrap;
        flex-shrink: 0;
      }

      .apikey-btn svg { width: 14px; height: 14px; }

      .apikey-btn.save {
        background: var(--color-accent);
        color: var(--color-text-inverse);
        min-width: 60px;
      }

      .apikey-btn.save:hover {
        background: var(--color-accent-hover);
        box-shadow: 0 2px 8px var(--color-accent-glow);
      }

      .apikey-btn.clear {
        background: var(--color-bg-alt);
        color: var(--color-text-secondary);
        min-width: 60px;
      }

      .apikey-btn.clear:hover {
        background: var(--color-danger-subtle);
        color: var(--color-danger);
      }

      /* Playback Control Row */
      .settings-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--space-4) 0;
      }

      .settings-row + .settings-row {
        border-top: 1px solid var(--color-border-light);
      }

      .settings-row-label {
        font-size: var(--text-sm);
        font-weight: 600;
        color: var(--color-text-primary);
      }

      .settings-row-right {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }

      /* Loop Cycle Button */
      .loop-cycle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-2);
        padding: var(--space-2) var(--space-4);
        border-radius: var(--radius-full);
        background: var(--color-bg-alt);
        border: 1px solid var(--color-border);
        color: var(--color-text-secondary);
        font-size: var(--text-xs);
        font-weight: 600;
        cursor: pointer;
        transition: all var(--transition-fast);
        white-space: nowrap;
      }

      .loop-cycle-btn:hover {
        background: var(--color-surface-hover);
        color: var(--color-text-primary);
      }

      .loop-cycle-btn svg { width: 16px; height: 16px; }

      .loop-cycle-btn.single-mode {
        background: var(--color-accent-subtle);
        color: var(--color-accent);
        border-color: var(--color-accent);
      }

      /* Volume */
      .volume-control {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-width: 150px;
      }

      .volume-icon {
        color: var(--color-text-tertiary);
        flex-shrink: 0;
        display: inline-flex;
      }

      .volume-icon svg { width: 18px; height: 18px; }

      .volume-slider {
        flex: 1;
        -webkit-appearance: none;
        appearance: none;
        height: 6px;
        border-radius: 3px;
        background: var(--color-border);
        outline: none;
        cursor: pointer;
      }

      .volume-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #FF5E3A;
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(255, 94, 58, 0.3);
        transition: transform var(--transition-fast);
      }

      .volume-slider::-webkit-slider-thumb:hover { transform: scale(1.15); }

      .volume-slider::-moz-range-thumb {
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #FF5E3A;
        cursor: pointer;
        border: none;
        box-shadow: 0 2px 6px rgba(255, 94, 58, 0.3);
      }

      .volume-value {
        font-size: var(--text-xs);
        font-weight: 600;
        color: var(--color-text-secondary);
        min-width: 32px;
        text-align: right;
        font-variant-numeric: tabular-nums;
      }

      /* Other — Link Row */
      .settings-link {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--space-4) 0;
        cursor: pointer;
        transition: color var(--transition-fast);
      }

      .settings-link + .settings-link {
        border-top: 1px solid var(--color-border-light);
      }

      .settings-link:hover .settings-link-label { color: var(--color-accent); }

      .settings-link-label {
        font-size: var(--text-sm);
        font-weight: 600;
        color: var(--color-text-primary);
        display: flex;
        align-items: center;
        gap: var(--space-3);
        transition: color var(--transition-fast);
      }

      .settings-link-label svg { width: 18px; height: 18px; color: var(--color-text-tertiary); }

      .settings-link-arrow { color: var(--color-text-tertiary); }
      .settings-link-arrow svg { width: 18px; height: 18px; }

      /* Footer */
      .settings-footer {
        text-align: center;
        padding: var(--space-8) 0 var(--space-4);
        color: var(--color-text-tertiary);
        font-size: var(--text-2xs);
      }

      /* Responsive */
      @media (max-width: 768px) {
        .settings-page {
          padding: var(--space-4) var(--space-3);
        }
        .apikey-input-row {
          flex-direction: column;
        }
        .apikey-btn {
          width: 100%;
          justify-content: center;
        }
      }
    </style>
  `
}

// ============================================================
//  区块渲染
// ============================================================

function _renderHeader() {
  return /* html */ `
    <div class="settings-header">
      <button class="settings-back-btn" data-action="go-back" aria-label="返回">
        ${icon('chevronRight') ? `<span style="transform:rotate(180deg);display:inline-flex;">${_svgArrowLeft()}</span>` : _svgArrowLeft()}
      </button>
      <h1 class="settings-title">设置</h1>
    </div>
  `
}

function _svgArrowLeft() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>'
}

function _svgEye() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'
}

function _svgEyeOff() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
}

function _svgCheck() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
}

function _svgX() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
}

function _svgSave() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>'
}

function _svgTrash() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>'
}

function _svgVolume() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><path d="M15.54 8.46a5 5 0 010 7.07"/></svg>'
}

function _svgVolumeFull() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><path d="M15.54 8.46a5 5 0 010 7.07"/><path d="M19.07 4.93a10 10 0 010 14.14"/></svg>'
}

function _svgInfo() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
}

function _svgMail() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>'
}

function _svgMusicNote() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="18" r="3"/><path d="M11 18V6l10-3v11"/><circle cx="18" cy="16" r="3"/></svg>'
}

function _renderApiKeyBlock(name, id, currentKey, hintText) {
  const hasKey = !!(currentKey && currentKey.length > 0)
  const maskedKey = hasKey
    ? currentKey.slice(0, 8) + '\u2022\u2022\u2022\u2022' + currentKey.slice(-4)
    : ''
  const inputValue = id === 'ds' ? _dsKeyInput : _mmKeyInput

  return /* html */ `
    <div class="apikey-block">
      <div class="apikey-label-row">
        <span class="apikey-label">
          ${name} API Key
          <span class="apikey-status-icon ${hasKey ? 'configured' : 'empty'}">
            ${hasKey ? _svgCheck() : _svgX()}
          </span>
        </span>
      </div>
      <div class="apikey-hint">${hintText}${hasKey ? ' \u00B7 ' + maskedKey : ''}</div>
      <div class="apikey-input-row">
        <div class="apikey-input-wrapper">
          <input
            type="password"
            class="apikey-input"
            id="${id}-key-input"
            value="${_escapeAttr(inputValue)}"
            placeholder="输入 ${name} API Key..."
            aria-label="${name} API Key"
            autocomplete="off"
          />
          <button class="apikey-toggle-vis" data-action="toggle-vis" data-key-id="${id}" aria-label="切换密码可见性" type="button">
            ${_svgEye()}
          </button>
        </div>
        <button class="apikey-btn save" data-action="save-key" data-key-id="${id}" type="button">
          ${_svgSave()} 保存
        </button>
        <button class="apikey-btn clear" data-action="test-key" data-key-id="${id}" type="button" style="background:var(--color-accent-subtle);color:var(--color-accent);border:1px solid var(--color-accent);">
          测试
        </button>
        <button class="apikey-btn clear" data-action="clear-key" data-key-id="${id}" type="button">
          ${_svgTrash()} 清除
        </button>
      </div>
    </div>
  `
}

function _renderPlaybackSection(loopMode, volume) {
  const currentMode = LOOP_MODES.find(m => m.value === loopMode) || LOOP_MODES[0]
  const isSingle = loopMode === 'single'

  return /* html */ `
    <div class="settings-row">
      <span class="settings-row-label">循环模式</span>
      <div class="settings-row-right">
        <button class="loop-cycle-btn${isSingle ? ' single-mode' : ''}"
                data-action="cycle-loop"
                data-current="${loopMode}"
                type="button">
          ${icon('loop')}
          ${currentMode.label}
        </button>
      </div>
    </div>
    <div class="settings-row">
      <span class="settings-row-label">音量</span>
      <div class="settings-row-right">
        <div class="volume-control">
          <span class="volume-icon">
            ${parseInt(volume) === 0 ? _svgVolume() : _svgVolumeFull()}
          </span>
          <input
            type="range"
            class="volume-slider"
            id="volume-slider"
            min="0"
            max="100"
            value="${volume}"
            aria-label="音量"
          />
          <span class="volume-value" id="volume-display">${volume}%</span>
        </div>
      </div>
    </div>
  `
}

function _renderOtherSection() {
  return /* html */ `
    <div class="settings-link" data-action="show-about" role="button" tabindex="0">
      <span class="settings-link-label">
        ${_svgMusicNote()}
        关于智曲
      </span>
      <span class="settings-link-arrow">${icon('chevronRight')}</span>
    </div>
    <div class="settings-link" data-action="show-feedback" role="button" tabindex="0">
      <span class="settings-link-label">
        ${_svgMail()}
        意见反馈
      </span>
      <span class="settings-link-arrow">${icon('chevronRight')}</span>
    </div>
  `
}

// ============================================================
//  交互处理
// ============================================================

function _handleClick(e) {
  const target = e.target.closest('[data-action]')
  if (!target) return

  const action = target.getAttribute('data-action')

  switch (action) {
    case 'go-back':
      _handleGoBack()
      break
    case 'save-key':
      _saveApiKey(target.getAttribute('data-key-id'))
      break
    case 'test-key':
      _testApiKey(target.getAttribute('data-key-id'))
      break
    case 'clear-key':
      _confirmClearKey(target.getAttribute('data-key-id'))
      break
    case 'toggle-vis':
      _toggleVisibility(target.getAttribute('data-key-id'))
      break
    case 'cycle-loop':
      _handleCycleLoop(target)
      break
    case 'show-about':
      _showAboutModal()
      break
    case 'show-feedback':
      _showFeedbackModal()
      break
  }
}

function _handleGoBack() {
  if (_app) _app.navigate('profile')
}

// --- API Key 保存 ---

function _saveApiKey(keyId) {
  _syncKeyInputs()

  if (keyId === 'ds') {
    if (_dsKeyInput.trim()) {
      saveDeepSeekKey(_dsKeyInput.trim())
      _app?.showToast?.('DeepSeek API Key 已保存', 'success')
    } else {
      _app?.showToast?.('请输入 DeepSeek API Key', 'warning')
    }
  } else if (keyId === 'mm') {
    if (_mmKeyInput.trim()) {
      saveMinimaxKey(_mmKeyInput.trim())
      _app?.showToast?.('MiniMax API Key 已保存', 'success')
    } else {
      _app?.showToast?.('请输入 MiniMax API Key', 'warning')
    }
  }

  _rerender()
}

// --- API Key 测试 ---

async function _testApiKey(keyId) {
  const testBtn = _container?.querySelector(`[data-action="test-key"][data-key-id="${keyId}"]`)

  // 按钮 loading 状态
  const originalText = testBtn ? testBtn.textContent : ''
  if (testBtn) {
    testBtn.disabled = true
    testBtn.textContent = '测试中…'
  }

  try {
    if (keyId === 'ds') {
      // DeepSeek: 发送一个极简请求验证 Key
      const result = await generateLyrics('测试', { language: 'zh' })
      _app?.showToast?.('DeepSeek API 连接成功！', 'success')
    } else if (keyId === 'mm') {
      // MiniMax: 验证 Key 格式（无法做轻量级 ping，仅检查格式）
      const key = loadMinimaxKey()
      if (!key || key.trim().length < 30) {
        _app?.showToast?.('MiniMax API Key 格式无效（长度不足 30 字符）', 'error')
        return
      }
      // 尝试一个简单的 HTTP HEAD 请求验证连通性
      const isDev = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
      const url = isDev
        ? 'https://api.minimaxi.com/v1/music_generation'
        : '/api/minimax/v1/music_generation'
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${key.trim()}`
          },
          body: JSON.stringify({ model: 'music-2.6-free', lyrics: '', output_format: 'url' })
        })
        if (res.status === 401 || res.status === 403) {
          _app?.showToast?.('MiniMax API Key 无效或已过期', 'error')
        } else {
          _app?.showToast?.('MiniMax API 连接成功！', 'success')
        }
      } catch {
        _app?.showToast?.('MiniMax API 网络连接失败，请检查网络', 'error')
      }
    }
  } catch (error) {
    if (error.code === 401 || error.code === 403) {
      _app?.showToast?.(`${keyId === 'ds' ? 'DeepSeek' : 'MiniMax'} API Key 无效`, 'error')
    } else {
      _app?.showToast?.(error.message || 'API 测试失败', 'error')
    }
  } finally {
    if (testBtn) {
      testBtn.disabled = false
      testBtn.textContent = originalText
    }
  }
}

// --- API Key 清除（带确认） ---

function _confirmClearKey(keyId) {
  const name = keyId === 'ds' ? 'DeepSeek' : 'MiniMax'
  if (!_app?.showModal) return

  _app.showModal({
    title: '确认清除',
    content: `
      <div style="text-align:center;padding:var(--space-4) 0;">
        <p style="font-size:var(--text-sm);color:var(--color-text-secondary);margin-bottom:var(--space-6);">
          确定要清除 ${_escapeHTML(name)} API Key 吗？<br/>清除后相关功能将无法使用。
        </p>
        <div style="display:flex;gap:var(--space-3);justify-content:center;">
          <button class="apikey-btn clear" data-action="confirm-clear" data-key-id="${keyId}" type="button" style="min-width:80px;">
            确认清除
          </button>
          <button class="apikey-btn save" data-action="cancel-clear" type="button" style="min-width:80px;background:var(--color-bg-alt);color:var(--color-text-secondary);">
            取消
          </button>
        </div>
      </div>
    `,
    size: 'sm',
    onClose: null
  })

  // 延迟绑定确认/取消按钮（因为 modal 刚渲染）
  setTimeout(() => {
    const confirmBtn = document.querySelector('[data-action="confirm-clear"]')
    const cancelBtn = document.querySelector('[data-action="cancel-clear"]')

    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        _doClearKey(keyId)
        _app?.closeModal?.()
      }, { once: true })
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        _app?.closeModal?.()
      }, { once: true })
    }
  }, 50)
}

function _doClearKey(keyId) {
  if (keyId === 'ds') {
    clearDeepSeekKey()
    _dsKeyInput = ''
    _app?.showToast?.('DeepSeek API Key 已清除', 'info')
  } else if (keyId === 'mm') {
    clearMinimaxKey()
    _mmKeyInput = ''
    _app?.showToast?.('MiniMax API Key 已清除', 'info')
  }
  _rerender()
}

// --- 密码可见性切换 ---

function _toggleVisibility(keyId) {
  const input = _container?.querySelector(`#${keyId}-key-input`)
  if (!input) return

  if (keyId === 'ds') {
    _dsVisible = !_dsVisible
    input.type = _dsVisible ? 'text' : 'password'
  } else {
    _mmVisible = !_mmVisible
    input.type = _mmVisible ? 'text' : 'password'
  }

  // 更新图标
  const visible = keyId === 'ds' ? _dsVisible : _mmVisible
  const toggleBtn = input.closest('.apikey-input-wrapper')?.querySelector('.apikey-toggle-vis')
  if (toggleBtn) {
    toggleBtn.innerHTML = visible ? _svgEyeOff() : _svgEye()
  }
}

// --- 循环模式切换 ---

function _handleCycleLoop(target) {
  const current = target.getAttribute('data-current') || 'list'
  const modes = ['list', 'single', 'order']
  const nextIdx = (modes.indexOf(current) + 1) % modes.length
  const nextMode = modes[nextIdx]

  saveSettings({ loopMode: nextMode })

  if (_app?.audioPlayer) {
    _app.audioPlayer.setLoopMode(nextMode)
  }

  const labels = { list: '列表循环', single: '单曲循环', order: '顺序播放' }
  _app?.showToast?.(labels[nextMode], 'info')

  _rerender()
}

// --- 音量实时更新 ---

function _handleVolumeChange(value) {
  const vol = parseInt(value)
  saveSettings({ volume: vol })

  if (_app?.audioPlayer) {
    _app.audioPlayer.setVolume(vol / 100)
  }

  const display = _container?.querySelector('#volume-display')
  if (display) display.textContent = vol + '%'

  const iconEl = _container?.querySelector('.volume-icon')
  if (iconEl) {
    iconEl.innerHTML = vol === 0 ? _svgVolume() : _svgVolumeFull()
  }
}

// --- 关于模态框 ---

function _showAboutModal() {
  if (!_app?.showModal) return

  _app.showModal({
    title: '关于智曲',
    content: `
      <div style="text-align:center;padding:var(--space-4) 0;">
        <div style="width:56px;height:56px;border-radius:50%;background:var(--color-accent-subtle);color:var(--color-accent);display:inline-flex;align-items:center;justify-content:center;margin-bottom:var(--space-4);">
          ${_svgMusicNote()}
        </div>
        <h3 style="font-size:var(--text-lg);font-weight:700;margin-bottom:var(--space-2);">智曲AI</h3>
        <p style="font-size:var(--text-sm);color:var(--color-text-secondary);line-height:var(--leading-relaxed);">
          智曲AI 是一款基于 <strong>DeepSeek</strong> 和 <strong>MiniMax</strong> 的 AI 音乐创作平台。<br/>
          只需输入灵感，AI 即可为你生成完整的歌曲——包括写词和谱曲。<br/><br/>
          无论是流行、摇滚、电子还是古典风格，智曲AI 都能帮你将创意变为旋律。
        </p>
      </div>
    `,
    size: 'sm'
  })
}

// --- 反馈模态框 ---

function _showFeedbackModal() {
  if (!_app?.showModal) return

  _app.showModal({
    title: '意见反馈',
    content: `
      <div style="text-align:center;padding:var(--space-4) 0;">
        <div style="width:56px;height:56px;border-radius:50%;background:#F4F0FF;color:#7C5CFC;display:inline-flex;align-items:center;justify-content:center;margin-bottom:var(--space-4);">
          ${_svgMail()}
        </div>
        <h3 style="font-size:var(--text-lg);font-weight:700;margin-bottom:var(--space-2);">反馈与建议</h3>
        <p style="font-size:var(--text-sm);color:var(--color-text-secondary);line-height:var(--leading-relaxed);">
          我们非常重视你的意见！<br/>
          如有任何问题、建议或想法，欢迎通过以下方式联系我们：<br/><br/>
          <strong>邮箱：</strong>feedback@zhiquai.com
        </p>
      </div>
    `,
    size: 'sm'
  })
}

// ============================================================
//  辅助函数
// ============================================================

function _syncKeyInputs() {
  const dsInput = _container?.querySelector('#ds-key-input')
  const mmInput = _container?.querySelector('#mm-key-input')
  if (dsInput) _dsKeyInput = dsInput.value
  if (mmInput) _mmKeyInput = mmInput.value
}

function _rerender() {
  if (!_container) return

  const state = getState()
  _state = state

  const settings = state.settings || {}
  const dsKey = state.deepseekApiKey || ''
  const mmKey = state.minimaxApiKey || ''

  if (!_dsKeyInput && dsKey) _dsKeyInput = dsKey
  if (!_mmKeyInput && mmKey) _mmKeyInput = mmKey

  _updateApiKeyUI('ds', dsKey, _dsKeyInput)
  _updateApiKeyUI('mm', mmKey, _mmKeyInput)

  // 更新循环模式
  const loopBtn = _container.querySelector('.loop-cycle-btn')
  if (loopBtn) {
    const mode = settings.loopMode || 'list'
    const currentMode = LOOP_MODES.find(m => m.value === mode) || LOOP_MODES[0]
    loopBtn.setAttribute('data-current', mode)
    loopBtn.classList.toggle('single-mode', mode === 'single')
    loopBtn.innerHTML = `${icon('loop')} ${currentMode.label}`
  }

  // 更新音量
  const volume = settings.volume !== undefined ? settings.volume : 80
  const slider = _container.querySelector('#volume-slider')
  if (slider) slider.value = volume
  const display = _container.querySelector('#volume-display')
  if (display) display.textContent = volume + '%'
  const iconEl = _container.querySelector('.volume-icon')
  if (iconEl) {
    iconEl.innerHTML = volume === 0 ? _svgVolume() : _svgVolumeFull()
  }
}

function _updateApiKeyUI(id, savedKey, inputValue) {
  const hasKey = !!(savedKey && savedKey.length > 0)
  const maskedKey = hasKey
    ? savedKey.slice(0, 8) + '\u2022\u2022\u2022\u2022' + savedKey.slice(-4)
    : ''

  // 更新输入框（不在焦点时）
  const input = _container?.querySelector(`#${id}-key-input`)
  if (input && input !== document.activeElement) {
    input.value = inputValue || ''
  }

  // 更新状态图标
  const statusIcon = input?.closest('.apikey-block')?.querySelector('.apikey-status-icon')
  if (statusIcon) {
    statusIcon.className = 'apikey-status-icon ' + (hasKey ? 'configured' : 'empty')
    statusIcon.innerHTML = hasKey ? _svgCheck() : _svgX()
  }

  // 更新 hint 文本
  const hint = input?.closest('.apikey-block')?.querySelector('.apikey-hint')
  if (hint) {
    const name = id === 'ds' ? 'DeepSeek' : 'MiniMax'
    const baseHint = id === 'ds' ? '用于 AI 写词功能' : '用于 AI 音乐生成'
    hint.textContent = hasKey ? `${baseHint} \u00B7 ${maskedKey}` : baseHint
  }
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
