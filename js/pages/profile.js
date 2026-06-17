/**
 * 智曲AI Web — Profile / 我 页面
 *
 * 用户个人中心：
 *   - 头像 (80px, CSS 剪影默认) / 昵称 / 简介编辑
 *   - 统计数据展示 (作品 · 播放 · 灵感)
 *   - 菜单导航 (设置 / 意见反馈 / 关于智曲)
 */

import { getState, loadProfile, saveProfile, loadPlayCount } from '../store.js'
import { icon } from '../app.js'

// ============================================================
//  内部状态
// ============================================================

let _container = null
let _state = null
let _app = null

// 编辑弹窗状态
let _editingNickname = false
let _tempNickname = ''

// 事件处理器引用 (用于 unmount 清理)
let _handler_click = null
let _handler_avatar_change = null
let _handler_keydown = null

// ============================================================
//  render() — 返回 HTML 字符串
// ============================================================

export function render(state) {
  _state = state
  _editingNickname = false
  _tempNickname = ''

  const profile = state.profile || {}
  const songs = state.songs || []
  const totalPlays = typeof state.totalPlays === 'number' ? state.totalPlays : 0
  const uniqueGenres = _countUniqueGenres(songs)

  return /* html */ `
    ${_renderStyles()}
    <div class="profile-page" id="profile-page-root">

      ${_renderTopLabel()}
      ${_renderProfileHero(profile)}
      ${_renderStatsRow(songs.length, totalPlays, uniqueGenres)}
      ${_renderMenuSection()}
      ${_renderFooter()}

      ${_renderNicknameModal(profile)}

      <input type="file"
             id="profile-avatar-input"
             accept="image/*"
             style="display:none;"
             aria-label="更换头像" />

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

  // --- 事件委托 (click) ---
  _handler_click = (e) => _handleInteraction(e)
  container.addEventListener('click', _handler_click)

  // --- 头像文件选择 ---
  const avatarInput = container.querySelector('#profile-avatar-input')
  if (avatarInput) {
    _handler_avatar_change = (e) => _handleAvatarChange(e)
    avatarInput.addEventListener('change', _handler_avatar_change)
  }

  // --- 昵称输入框回车确认 & ESC 关闭 ---
  const nicknameInput = container.querySelector('#nickname-edit-input')
  if (nicknameInput) {
    _handler_keydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        _saveNickname()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        _cancelNicknameEdit()
      }
    }
    nicknameInput.addEventListener('keydown', _handler_keydown)
  }
}

// ============================================================
//  unmount() — 清理事件监听器 & 状态
// ============================================================

export function unmount() {
  if (_handler_click && _container) {
    _container.removeEventListener('click', _handler_click)
  }

  const avatarInput = _container?.querySelector('#profile-avatar-input')
  if (avatarInput && _handler_avatar_change) {
    avatarInput.removeEventListener('change', _handler_avatar_change)
  }

  const nicknameInput = _container?.querySelector('#nickname-edit-input')
  if (nicknameInput && _handler_keydown) {
    nicknameInput.removeEventListener('keydown', _handler_keydown)
  }

  _handler_click = null
  _handler_avatar_change = null
  _handler_keydown = null
  _editingNickname = false
  _tempNickname = ''
  _container = null
  _state = null
  _app = null
}

// ============================================================
//  区块渲染函数
// ============================================================

function _renderStyles() {
  return /* html */ `
    <style>
      /* ===== Profile Page Layout ===== */
      .profile-page {
        padding: var(--space-8) var(--space-6);
        max-width: 640px;
        margin: 0 auto;
      }

      /* ===== Top Label ===== */
      .profile-top-label {
        text-align: center;
        font-size: var(--text-2xs);
        font-weight: 600;
        letter-spacing: 0.18em;
        color: var(--color-text-tertiary);
        text-transform: uppercase;
        margin-bottom: var(--space-4);
        padding-top: var(--space-2);
      }

      /* ===== Profile Hero ===== */
      .profile-hero {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: var(--space-6) 0 var(--space-8);
        margin-bottom: var(--space-6);
      }

      .profile-avatar-wrapper {
        position: relative;
        margin-bottom: var(--space-4);
        cursor: pointer;
      }

      .profile-avatar {
        width: 80px;
        height: 80px;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--color-accent), var(--color-accent-hover));
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        box-shadow: 0 4px 20px var(--color-accent-glow);
        transition: all var(--transition-base);
      }

      .profile-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .profile-avatar .avatar-silhouette {
        color: rgba(255, 255, 255, 0.9);
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .profile-avatar .avatar-silhouette svg {
        width: 44px;
        height: 44px;
      }

      .profile-avatar-wrapper:hover .profile-avatar {
        transform: scale(1.06);
        box-shadow: 0 8px 28px var(--color-accent-glow);
      }

      .profile-avatar-edit-badge {
        position: absolute;
        bottom: 0;
        right: 0;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: var(--color-surface);
        border: 2px solid var(--color-border-light);
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--color-text-secondary);
        box-shadow: var(--shadow-sm);
        transition: all var(--transition-fast);
      }

      .profile-avatar-wrapper:hover .profile-avatar-edit-badge {
        color: var(--color-accent);
        border-color: var(--color-accent);
      }

      .profile-avatar-edit-badge svg {
        width: 13px;
        height: 13px;
      }

      .profile-nickname-wrap {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin-bottom: var(--space-2);
        cursor: pointer;
        transition: all var(--transition-fast);
      }

      .profile-nickname-wrap:hover .profile-nickname {
        color: var(--color-accent);
      }

      .profile-nickname {
        font-size: var(--text-xl);
        font-weight: 700;
        color: var(--color-text-primary);
        letter-spacing: var(--tracking-tight);
        transition: color var(--transition-fast);
      }

      .profile-nickname-edit-icon {
        color: var(--color-text-tertiary);
        opacity: 0;
        transition: all var(--transition-fast);
      }

      .profile-nickname-edit-icon svg {
        width: 16px;
        height: 16px;
      }

      .profile-nickname-wrap:hover .profile-nickname-edit-icon {
        opacity: 1;
        color: var(--color-accent);
      }

      .profile-bio {
        font-size: var(--text-sm);
        color: var(--color-text-secondary);
        text-align: center;
        max-width: 300px;
        line-height: var(--leading-relaxed);
      }

      /* ===== Stats Row ===== */
      .profile-stats {
        display: flex;
        justify-content: center;
        gap: var(--space-6);
        padding: var(--space-5) var(--space-6);
        margin-bottom: var(--space-8);
        background: var(--color-surface);
        border-radius: var(--radius-xl);
        box-shadow: var(--shadow-xs);
        border: 1px solid var(--color-border-light);
      }

      .profile-stat-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-1);
        flex: 1;
        text-align: center;
      }

      .profile-stat-value {
        font-size: var(--text-2xl);
        font-weight: 800;
        color: var(--color-text-primary);
        letter-spacing: var(--tracking-tight);
        font-variant-numeric: tabular-nums;
        line-height: 1;
      }

      .profile-stat-label {
        font-size: var(--text-2xs);
        color: var(--color-text-tertiary);
        font-weight: 500;
      }

      .profile-stat-divider {
        width: 1px;
        background: var(--color-border);
        align-self: stretch;
      }

      /* ===== Menu Section ===== */
      .profile-menu {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        margin-bottom: var(--space-12);
        background: var(--color-surface);
        border-radius: var(--radius-xl);
        overflow: hidden;
        box-shadow: var(--shadow-xs);
        border: 1px solid var(--color-border-light);
      }

      .profile-menu-item {
        display: flex;
        align-items: center;
        gap: var(--space-4);
        padding: var(--space-4) var(--space-5);
        cursor: pointer;
        transition: background var(--transition-fast), transform var(--transition-fast);
        border: none;
        background: none;
        width: 100%;
        text-align: left;
        color: var(--color-text-primary);
        font-size: var(--text-base);
        font-family: inherit;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }

      .profile-menu-item:hover {
        background: var(--color-surface-hover);
      }

      .profile-menu-item:active {
        transform: scale(0.995);
      }

      .profile-menu-item .menu-icon {
        width: 36px;
        height: 36px;
        border-radius: var(--radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .profile-menu-item .menu-icon svg {
        width: 20px;
        height: 20px;
      }

      .profile-menu-item .menu-icon.menu-settings {
        background: #FFF3EE;
        color: #FF5E3A;
      }

      .profile-menu-item .menu-icon.menu-feedback {
        background: #F4F0FF;
        color: #7C5CFC;
      }

      .profile-menu-item .menu-icon.menu-about {
        background: #E8F5F0;
        color: #1D9E75;
      }

      .profile-menu-item .menu-label {
        flex: 1;
        font-weight: 600;
        font-size: var(--text-sm);
      }

      .profile-menu-item .menu-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      .profile-menu-item .menu-dot.orange {
        background: var(--color-accent);
      }

      .profile-menu-item .menu-dot.purple {
        background: #7C5CFC;
      }

      .profile-menu-item .menu-dot.green {
        background: #1D9E75;
      }

      .profile-menu-item .menu-arrow {
        color: var(--color-text-tertiary);
        flex-shrink: 0;
        font-size: var(--text-lg);
        font-weight: 300;
        line-height: 1;
      }

      /* ===== Footer ===== */
      .profile-footer {
        text-align: center;
        padding: var(--space-6) 0;
        color: var(--color-text-tertiary);
        font-size: var(--text-2xs);
        font-weight: 500;
      }

      /* ===== Nickname Edit Modal ===== */
      .profile-modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: var(--z-modal);
        animation: profileFadeIn 0.15s ease-out;
      }

      @keyframes profileFadeIn {
        from { opacity: 0; }
        to   { opacity: 1; }
      }

      .profile-modal-dialog {
        background: var(--color-surface);
        border-radius: var(--radius-xl);
        padding: var(--space-7) var(--space-6);
        max-width: 360px;
        width: 90%;
        box-shadow: var(--shadow-xl);
        animation: profileModalPop 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
      }

      @keyframes profileModalPop {
        from {
          opacity: 0;
          transform: scale(0.92) translateY(10px);
        }
        to {
          opacity: 1;
          transform: scale(1) translateY(0);
        }
      }

      .profile-modal-title {
        font-size: var(--text-lg);
        font-weight: 700;
        color: var(--color-text-primary);
        margin-bottom: var(--space-5);
        text-align: center;
      }

      .profile-modal-input {
        width: 100%;
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-md);
        border: 1px solid var(--color-border);
        background: var(--color-bg);
        font-size: var(--text-base);
        color: var(--color-text-primary);
        outline: none;
        transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
        margin-bottom: var(--space-6);
        box-sizing: border-box;
      }

      .profile-modal-input:focus {
        border-color: var(--color-accent);
        box-shadow: 0 0 0 3px var(--color-accent-glow);
      }

      .profile-modal-input::placeholder {
        color: var(--color-text-tertiary);
      }

      .profile-modal-actions {
        display: flex;
        gap: var(--space-3);
      }

      .profile-modal-btn {
        flex: 1;
        padding: var(--space-3) var(--space-4);
        border-radius: var(--radius-full);
        font-size: var(--text-sm);
        font-weight: 600;
        cursor: pointer;
        border: none;
        font-family: inherit;
        transition: all var(--transition-fast);
      }

      .profile-modal-btn.cancel {
        background: var(--color-bg-alt);
        color: var(--color-text-secondary);
      }

      .profile-modal-btn.cancel:hover {
        background: var(--color-surface-hover);
        color: var(--color-text-primary);
      }

      .profile-modal-btn.confirm {
        background: var(--color-accent);
        color: var(--color-text-inverse);
      }

      .profile-modal-btn.confirm:hover {
        background: var(--color-accent-hover);
        box-shadow: 0 2px 12px var(--color-accent-glow);
      }

      /* ===== Responsive ===== */
      @media (max-width: 768px) {
        .profile-page {
          padding: var(--space-4) var(--space-3);
        }

        .profile-stats {
          gap: var(--space-3);
          padding: var(--space-4) var(--space-3);
        }

        .profile-stat-value {
          font-size: var(--text-xl);
        }

        .profile-hero {
          padding: var(--space-4) 0 var(--space-6);
        }
      }
    </style>
  `
}

/**
 * 顶部小标签: "个人中心 / PROFILE"
 */
function _renderTopLabel() {
  return /* html */ `
    <div class="profile-top-label">个人中心 / Profile</div>
  `
}

/**
 * 头像 + 昵称 + 简介
 *
 * 默认头像: 使用 CSS 绘制头 + 身体剪影 (SVG silhouette)
 */
function _renderProfileHero(profile) {
  const avatar = profile.avatar || ''
  const nickname = profile.nickname || '音乐创作者'
  const bio = profile.bio || '用音符记录生活的美好'

  return /* html */ `
    <div class="profile-hero">
      <div class="profile-avatar-wrapper"
           data-action="change-avatar"
           aria-label="更换头像"
           role="button"
           tabindex="0">
        <div class="profile-avatar" id="profile-avatar">
          ${avatar
            ? `<img src="${_escapeAttr(avatar)}" alt="${_escapeAttr(nickname)}" />`
            : _renderSilhouetteSVG()
          }
        </div>
        <div class="profile-avatar-edit-badge">
          ${_cameraIcon()}
        </div>
      </div>

      <div class="profile-nickname-wrap"
           data-action="edit-nickname"
           role="button"
           tabindex="0"
           aria-label="编辑昵称">
        <span class="profile-nickname">${_escapeHTML(nickname)}</span>
        <span class="profile-nickname-edit-icon">
          ${_editIcon()}
        </span>
      </div>

      <p class="profile-bio">${_escapeHTML(bio)}</p>
    </div>
  `
}

/**
 * 默认头像剪影 — 装饰性头 + 身体 (纯 CSS/SVG)
 */
function _renderSilhouetteSVG() {
  return /* html */ `
    <span class="avatar-silhouette">
      <svg viewBox="0 0 48 48" fill="rgba(255,255,255,0.8)">
        <!-- Head -->
        <circle cx="24" cy="16" r="9" />
        <!-- Body -->
        <ellipse cx="24" cy="40" rx="14" ry="12" />
      </svg>
    </span>
  `
}

/**
 * 相机图标 (用于头像编辑徽章)
 */
function _cameraIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/>
    <circle cx="12" cy="13" r="4"/>
  </svg>`
}

/**
 * 编辑图标 (用于昵称旁)
 */
function _editIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>`
}

/**
 * 统计行: 作品 · 播放 · 灵感
 */
function _renderStatsRow(songCount, totalPlays, uniqueGenres) {
  return /* html */ `
    <div class="profile-stats">
      <div class="profile-stat-item">
        <span class="profile-stat-value">${songCount}</span>
        <span class="profile-stat-label">作品</span>
      </div>
      <div class="profile-stat-divider"></div>
      <div class="profile-stat-item">
        <span class="profile-stat-value">${totalPlays}</span>
        <span class="profile-stat-label">播放</span>
      </div>
      <div class="profile-stat-divider"></div>
      <div class="profile-stat-item">
        <span class="profile-stat-value">${uniqueGenres}</span>
        <span class="profile-stat-label">灵感</span>
      </div>
    </div>
  `
}

/**
 * 菜单列表: 设置 / 意见反馈 / 关于智曲
 */
function _renderMenuSection() {
  return /* html */ `
    <div class="profile-menu">

      <button class="profile-menu-item" data-action="go-settings" aria-label="设置">
        <div class="menu-icon menu-settings">
          ${icon('gear')}
        </div>
        <span class="menu-label">设置</span>
        <span class="menu-dot orange"></span>
        <span class="menu-arrow">&#8250;</span>
      </button>

      <button class="profile-menu-item" data-action="show-feedback" aria-label="意见反馈">
        <div class="menu-icon menu-feedback">
          ${_mailIcon()}
        </div>
        <span class="menu-label">意见反馈</span>
        <span class="menu-dot purple"></span>
        <span class="menu-arrow">&#8250;</span>
      </button>

      <button class="profile-menu-item" data-action="show-about" aria-label="关于智曲">
        <div class="menu-icon menu-about">
          ${icon('infoCircle')}
        </div>
        <span class="menu-label">关于智曲</span>
        <span class="menu-dot green"></span>
        <span class="menu-arrow">&#8250;</span>
      </button>

    </div>
  `
}

/**
 * 邮件图标
 */
function _mailIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
    <polyline points="22,6 12,13 2,6"/>
  </svg>`
}

/**
 * 底部: "智曲AI v1.0.0"
 */
function _renderFooter() {
  return /* html */ `
    <div class="profile-footer">
      智曲AI v1.0.0
    </div>
  `
}

/**
 * 昵称编辑弹窗
 */
function _renderNicknameModal(profile) {
  if (!_editingNickname) return ''

  return /* html */ `
    <div class="profile-modal-overlay"
         id="nickname-modal-overlay"
         data-action="cancel-nickname">
      <div class="profile-modal-dialog" onclick="event.stopPropagation()">
        <h3 class="profile-modal-title">编辑昵称</h3>
        <input
          type="text"
          class="profile-modal-input"
          id="nickname-edit-input"
          value="${_escapeAttr(_tempNickname)}"
          placeholder="输入昵称..."
          maxlength="16"
          aria-label="昵称"
          autofocus
        />
        <div class="profile-modal-actions">
          <button class="profile-modal-btn cancel" data-action="cancel-nickname">取消</button>
          <button class="profile-modal-btn confirm" data-action="save-nickname">确认</button>
        </div>
      </div>
    </div>
  `
}

// ============================================================
//  交互处理
// ============================================================

/**
 * 点击事件委托统一入口
 */
function _handleInteraction(e) {
  const target = e.target.closest('[data-action]')
  if (!target) return

  const action = target.getAttribute('data-action')

  switch (action) {
    case 'change-avatar':
      _triggerAvatarInput()
      break

    case 'edit-nickname':
      _openNicknameEditor()
      break

    case 'go-settings':
      e.preventDefault()
      _app?.navigate('settings')
      break

    case 'show-feedback':
      _showInfoModal('feedback')
      break

    case 'show-about':
      _showInfoModal('about')
      break

    case 'cancel-nickname':
      _cancelNicknameEdit()
      break

    case 'save-nickname':
      _saveNickname()
      break

    default:
      break
  }
}

/**
 * 触发隐藏的文件选择器
 */
function _triggerAvatarInput() {
  const input = _container?.querySelector('#profile-avatar-input')
  if (input) input.click()
}

/**
 * 头像文件 → Base64 → 保存到 profile
 */
function _handleAvatarChange(e) {
  const file = e.target.files?.[0]
  if (!file) return

  const reader = new FileReader()
  reader.onload = () => {
    const base64 = reader.result
    saveProfile({ avatar: base64 })

    // 即时更新头像 DOM
    const avatarEl = _container?.querySelector('#profile-avatar')
    if (avatarEl) {
      const name = (_state?.profile?.nickname) || '音乐创作者'
      avatarEl.innerHTML = `<img src="${_escapeAttr(base64)}" alt="${_escapeAttr(name)}" />`
    }

    _app?.showToast?.('头像已更新', 'success')
  }
  reader.readAsDataURL(file)

  // 重置 input，以便再次选择相同文件
  e.target.value = ''
}

/**
 * 打开昵称编辑弹窗
 */
function _openNicknameEditor() {
  _editingNickname = true
  _tempNickname = _state?.profile?.nickname || '音乐创作者'
  _rerender()
}

/**
 * 取消昵称编辑
 */
function _cancelNicknameEdit() {
  _editingNickname = false
  _tempNickname = ''
  _rerender()
}

/**
 * 保存昵称
 */
function _saveNickname() {
  const input = _container?.querySelector('#nickname-edit-input')
  const newName = (input?.value || '').trim()

  if (!newName) {
    _app?.showToast?.('昵称不能为空', 'warning')
    return
  }

  if (newName.length > 16) {
    _app?.showToast?.('昵称不能超过 16 个字符', 'warning')
    return
  }

  saveProfile({ nickname: newName })
  _editingNickname = false
  _tempNickname = ''

  _app?.showToast?.('昵称已更新', 'success')
  _rerender()
}

/**
 * 显示信息弹窗: 关于 / 反馈
 */
function _showInfoModal(type) {
  if (type === 'about') {
    _showAboutModal()
  } else {
    _showFeedbackModal()
  }
}

/**
 * 关于智曲 弹窗
 */
function _showAboutModal() {
  if (!_app?.showModal) return

  const content = /* html */ `
    <div style="text-align:center;padding:var(--space-4) 0;">
      <div style="
        width:64px;height:64px;
        border-radius:50%;
        display:inline-flex;
        align-items:center;
        justify-content:center;
        margin-bottom:var(--space-4);
        background:var(--color-accent-subtle);
        color:var(--color-accent);
      ">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="width:32px;height:32px;">
          <circle cx="8" cy="18" r="3"/>
          <path d="M11 18V6l10-3v11"/>
          <circle cx="18" cy="16" r="3"/>
        </svg>
      </div>
      <h3 style="font-size:var(--text-lg);font-weight:700;margin-bottom:var(--space-3);">智曲AI</h3>
      <p style="font-size:var(--text-sm);color:var(--color-text-secondary);line-height:var(--leading-relaxed);margin-bottom:var(--space-4);">
        智曲AI是一款基于<strong>DeepSeek</strong>和<strong>MiniMax</strong>的AI音乐创作平台。<br/>
        只需输入灵感，AI即可为你生成完整的歌曲——包括写词和谱曲。<br/><br/>
        无论是流行、摇滚、电子还是古典风格，智曲AI都能帮你将创意变为旋律。
      </p>
      <button
        onclick="document.getElementById('modal-close-btn')?.click()"
        style="
          padding:var(--space-3) var(--space-6);
          border-radius:var(--radius-full);
          background:var(--color-accent);
          color:var(--color-text-inverse);
          font-size:var(--text-sm);
          font-weight:600;
          cursor:pointer;
          border:none;
          transition:all var(--transition-base);
        "
        onmouseover="this.style.background='var(--color-accent-hover)';this.style.transform='translateY(-1px)'"
        onmouseout="this.style.background='var(--color-accent)';this.style.transform='translateY(0)'"
      >知道了</button>
    </div>
  `

  _app.showModal({
    title: '关于智曲AI',
    content: content,
    size: 'sm'
  })
}

/**
 * 意见反馈 弹窗
 */
function _showFeedbackModal() {
  if (!_app?.showModal) return

  const content = /* html */ `
    <div style="text-align:center;padding:var(--space-4) 0;">
      <div style="
        width:64px;height:64px;
        border-radius:50%;
        display:inline-flex;
        align-items:center;
        justify-content:center;
        margin-bottom:var(--space-4);
        background:#F4F0FF;
        color:#7C5CFC;
      ">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="width:32px;height:32px;">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
          <polyline points="22,6 12,13 2,6"/>
        </svg>
      </div>
      <h3 style="font-size:var(--text-lg);font-weight:700;margin-bottom:var(--space-3);">反馈与建议</h3>
      <p style="font-size:var(--text-sm);color:var(--color-text-secondary);line-height:var(--leading-relaxed);margin-bottom:var(--space-4);">
        我们非常重视你的意见！<br/>
        如有任何问题、建议或想法，欢迎通过以下方式联系我们：<br/><br/>
        <strong>邮箱：</strong>feedback@zhiquai.com<br/>
        <strong>微信：</strong>智曲AI官方公众号
      </p>
      <button
        onclick="document.getElementById('modal-close-btn')?.click()"
        style="
          padding:var(--space-3) var(--space-6);
          border-radius:var(--radius-full);
          background:var(--color-accent);
          color:var(--color-text-inverse);
          font-size:var(--text-sm);
          font-weight:600;
          cursor:pointer;
          border:none;
          transition:all var(--transition-base);
        "
        onmouseover="this.style.background='var(--color-accent-hover)';this.style.transform='translateY(-1px)'"
        onmouseout="this.style.background='var(--color-accent)';this.style.transform='translateY(0)'"
      >知道了</button>
    </div>
  `

  _app.showModal({
    title: '反馈与建议',
    content: content,
    size: 'sm'
  })
}

// ============================================================
//  局部重新渲染 (即时 UI 更新)
// ============================================================

function _rerender() {
  if (!_container) return

  const state = getState()
  _state = state

  const profile = state.profile || {}
  const songs = state.songs || []
  const totalPlays = typeof state.totalPlays === 'number' ? state.totalPlays : 0
  const uniqueGenres = _countUniqueGenres(songs)

  // 更新头像
  const avatarEl = _container.querySelector('#profile-avatar')
  if (avatarEl) {
    const avatar = profile.avatar || ''
    const nickname = profile.nickname || '音乐创作者'
    if (avatar) {
      avatar.innerHTML = `<img src="${_escapeAttr(avatar)}" alt="${_escapeAttr(nickname)}" />`
    } else {
      avatar.innerHTML = _renderSilhouetteSVG()
    }
  }

  // 更新昵称
  const nicknameEl = _container.querySelector('.profile-nickname')
  if (nicknameEl) {
    nicknameEl.textContent = profile.nickname || '音乐创作者'
  }

  // 更新简介
  const bioEl = _container.querySelector('.profile-bio')
  if (bioEl) {
    bioEl.textContent = profile.bio || '用音符记录生活的美好'
  }

  // 更新统计
  const statValues = _container.querySelectorAll('.profile-stat-value')
  if (statValues.length >= 3) {
    statValues[0].textContent = songs.length
    statValues[1].textContent = totalPlays
    statValues[2].textContent = uniqueGenres
  }

  // 更新昵称编辑弹窗
  const existingModal = _container.querySelector('.profile-modal-overlay')
  if (existingModal) {
    if (!_editingNickname) {
      existingModal.remove()
    } else {
      // 刷新弹窗 DOM
      const pageRoot = _container.querySelector('#profile-page-root')
      if (pageRoot) {
        existingModal.remove()
        pageRoot.insertAdjacentHTML('beforeend', _renderNicknameModal(profile))
        // 聚焦输入框
        setTimeout(() => {
          const input = _container?.querySelector('#nickname-edit-input')
          if (input) {
            input.focus()
            input.setSelectionRange(input.value.length, input.value.length)

            // 重新绑定键盘事件
            if (_handler_keydown) {
              input.removeEventListener('keydown', _handler_keydown)
            }
            _handler_keydown = (e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                _saveNickname()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                _cancelNicknameEdit()
              }
            }
            input.addEventListener('keydown', _handler_keydown)
          }
        }, 100)
      }
    }
  } else if (_editingNickname) {
    const pageRoot = _container.querySelector('#profile-page-root')
    if (pageRoot) {
      pageRoot.insertAdjacentHTML('beforeend', _renderNicknameModal(profile))
      // 聚焦输入框 & 绑定键盘事件
      setTimeout(() => {
        const input = _container?.querySelector('#nickname-edit-input')
        if (input) {
          input.focus()
          input.setSelectionRange(input.value.length, input.value.length)

          if (_handler_keydown) {
            input.removeEventListener('keydown', _handler_keydown)
          }
          _handler_keydown = (e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              _saveNickname()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              _cancelNicknameEdit()
            }
          }
          input.addEventListener('keydown', _handler_keydown)
        }
      }, 100)
    }
  }
}

// ============================================================
//  工具函数
// ============================================================

/**
 * 统计不重复的音乐风格数量
 */
function _countUniqueGenres(songs) {
  if (!songs || !songs.length) return 0
  const genres = new Set()
  for (const song of songs) {
    const genreId = (song.genre && typeof song.genre === 'object') ? song.genre.id : null
    if (genreId) {
      genres.add(genreId)
    }
  }
  return genres.size
}

/**
 * HTML 转义 — 文本节点使用
 */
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

/**
 * HTML 属性值转义
 */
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
