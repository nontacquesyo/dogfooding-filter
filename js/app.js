// ===== Dogfooding Filter App (v3 - ステップごと除外確認) =====

class DogfoodingApp {
  constructor() {
    this.items = [];
    this.selections = [];
    this.currentStepIndex = 0;
    this.expandedItems = new Set();
    this.expandedExcludes = new Set();
    this.dataSource = '';
  }

  init() {
    this.renderHeader();
    this.renderStats();
    this.renderProgressBar();
    this.renderDecisionSteps();
    this.renderResetButton();
    this.renderResults();
    this.updateAll();
  }

  loadData(newItems, fileName) {
    this.items = newItems;
    this.dataSource = fileName || 'CSV';
    this.selections = [];
    this.currentStepIndex = 0;
    this.expandedItems.clear();
    this.expandedExcludes.clear();
    this.init();
  }

  // ===== Header (title only) =====
  renderHeader() {
    const header = document.getElementById('app-header');
    header.innerHTML = `
      <h1><span class="mono-icon">🐕</span> Dogfooding Filter</h1>
      <p class="subtitle">FY26 LMS PS Dogfooding</p>
    `;
  }

  // ===== Stats Bar (below file upload) =====
  renderStats() {
    const statsBar = document.getElementById('stats-bar');
    if (this.items.length === 0) {
      statsBar.innerHTML = '';
      return;
    }
    const stats = getStats(this.items);
    const typePills = Object.entries(stats.typeCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => `
        <div class="stat-pill">
          <span>${this.escapeHtml(type)}</span>
          <span class="stat-value">${count}</span>
        </div>
      `).join('');
    
    statsBar.innerHTML = `
      <p class="subtitle-note">${this.escapeHtml(this.dataSource)}</p>
      <div class="header-stats">
        <div class="stat-pill stat-pill-primary">
          <span>全項目</span>
          <span class="stat-value">${stats.total}</span>
        </div>
        ${typePills}
      </div>
    `;
  }

  // ===== Progress Bar =====
  renderProgressBar() {
    const container = document.getElementById('progress-container');
    const steps = DECISION_TREE.steps;
    
    container.innerHTML = `
      <div class="progress-bar">
        ${steps.map((step, i) => `
          <div class="progress-step" data-step="${i}" id="progress-step-${i}">
            <div class="progress-dot">${i + 1}</div>
            <div class="progress-label">${step.icon} ${step.question.replace('で絞り込み', '')}</div>
          </div>
        `).join('')}
        <div class="progress-step" id="progress-step-result">
          <div class="progress-dot">✓</div>
          <div class="progress-label">─ 結果</div>
        </div>
      </div>
    `;
  }

  updateProgressBar() {
    DECISION_TREE.steps.forEach((_, i) => {
      const el = document.getElementById(`progress-step-${i}`);
      el.classList.remove('completed', 'active');
      
      if (i < this.currentStepIndex) {
        el.classList.add('completed');
        el.querySelector('.progress-dot').textContent = '✓';
      } else if (i === this.currentStepIndex) {
        el.classList.add('active');
        el.querySelector('.progress-dot').textContent = i + 1;
      } else {
        el.querySelector('.progress-dot').textContent = i + 1;
      }
    });
    
    const resultEl = document.getElementById('progress-step-result');
    resultEl.classList.remove('completed', 'active');
    if (this.currentStepIndex >= DECISION_TREE.steps.length) {
      resultEl.classList.add('active');
    } else if (this.selections.length === DECISION_TREE.steps.length) {
      resultEl.classList.add('completed');
    }
  }

  // ===== Decision Steps =====
  renderDecisionSteps() {
    const container = document.getElementById('decision-steps');
    const steps = DECISION_TREE.steps;
    
    container.innerHTML = steps.map((step, i) => `
      <div class="step-card" id="step-card-${step.id}" data-step-index="${i}">
        <div class="step-header" onclick="app.toggleStep(${i})">
          <div class="step-icon">${step.icon}</div>
          <div class="step-info">
            <h3>Step ${i + 1}: ${step.question}</h3>
            <p>${step.description}</p>
          </div>
          <div class="step-counts" id="step-counts-${step.id}"></div>
          <div class="step-selection" id="step-selection-${step.id}"></div>
        </div>
        <div class="step-body" id="step-body-${step.id}">
          <div class="option-grid" id="step-options-${step.id}"></div>
          <div class="exclude-preview" id="step-exclude-${step.id}"></div>
        </div>
      </div>
    `).join('');
  }

  updateDecisionSteps() {
    const steps = DECISION_TREE.steps;
    
    steps.forEach((step, i) => {
      const card = document.getElementById(`step-card-${step.id}`);
      const selectionEl = document.getElementById(`step-selection-${step.id}`);
      const countsEl = document.getElementById(`step-counts-${step.id}`);
      const optionsEl = document.getElementById(`step-options-${step.id}`);
      const excludeEl = document.getElementById(`step-exclude-${step.id}`);
      
      card.classList.remove('active', 'completed', 'disabled');
      
      const itemsBefore = this.getItemsAtStep(i);
      
      if (i < this.currentStepIndex) {
        card.classList.add('completed');
        const sel = this.selections[i];
        if (sel) {
          const selectedOpt = step.options[sel.optionIndex];
          const itemsAfter = itemsBefore.filter(selectedOpt.filter);
          const excluded = itemsBefore.length - itemsAfter.length;
          
          selectionEl.innerHTML = `<span class="badge ${selectedOpt.badgeClass}">${selectedOpt.label}</span>`;
          countsEl.innerHTML = `
            <span class="count-flow">
              ${itemsBefore.length} → <strong>${itemsAfter.length}</strong>
              ${excluded > 0 ? `<span class="count-excluded">(-${excluded})</span>` : ''}
            </span>
          `;
        }
        optionsEl.innerHTML = '';
        excludeEl.innerHTML = '';
      } else if (i === this.currentStepIndex) {
        card.classList.add('active');
        selectionEl.innerHTML = '';
        countsEl.innerHTML = `<span class="count-input">${itemsBefore.length} 件</span>`;
        this.renderStepOptions(step, i, optionsEl, excludeEl, itemsBefore);
      } else {
        card.classList.add('disabled');
        selectionEl.innerHTML = '';
        countsEl.innerHTML = '';
        optionsEl.innerHTML = '';
        excludeEl.innerHTML = '';
      }
    });
  }

  renderStepOptions(step, stepIndex, container, excludeContainer, currentItems) {
    const options = step.options;
    
    container.innerHTML = options.map((opt, optIndex) => {
      const remaining = currentItems.filter(opt.filter).length;
      const excluded = currentItems.length - remaining;
      const isSelected = this.selections[stepIndex]?.optionIndex === optIndex;
      
      return `
        <button 
          class="option-btn ${isSelected ? 'selected' : ''}"
          onclick="app.selectOption(${stepIndex}, ${optIndex})"
          id="option-${step.id}-${optIndex}"
        >
          <div class="option-main">
            <span class="option-label">${this.escapeHtml(opt.label)}</span>
            <span class="option-desc">${this.escapeHtml(opt.description || '')}</span>
          </div>
          <div class="option-stats">
            ${excluded > 0 
              ? `<span class="option-excluded">-${excluded}</span>` 
              : '<span class="option-no-change">±0</span>'
            }
            <span class="option-remaining">→ ${remaining}</span>
          </div>
        </button>
      `;
    }).join('');
    
    // Show excluded items preview if a selection is active
    const sel = this.selections[stepIndex];
    if (sel !== undefined) {
      const selectedOpt = options[sel.optionIndex];
      const excludedItems = currentItems.filter(selectedOpt.excludeFilter);
      
      if (excludedItems.length > 0) {
        const isOpen = this.expandedExcludes.has(step.id);
        excludeContainer.innerHTML = `
          <div class="exclude-header" onclick="app.toggleExcludePreview('${step.id}')">
            <span>${excludedItems.length} 件を除外 / ${currentItems.length - excludedItems.length} 件残る</span>
            <span class="expand-icon">${isOpen ? '▲' : '▼'}</span>
          </div>
          ${isOpen ? `
            <div class="exclude-list">
              ${excludedItems.map(item => `
                <div class="exclude-item">
                  <span class="exclude-key">${item.issueKey}</span>
                  <span class="exclude-summary">${this.highlightBrackets(item.summary)}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
          <button class="confirm-btn" onclick="app.confirmStep(${stepIndex})">
            → 確認して次へ進む
          </button>
        `;
      } else {
        excludeContainer.innerHTML = `
          <div class="exclude-header no-excludes">
            <span>除外なし / 全件がそのまま次のステップへ</span>
          </div>
          <button class="confirm-btn" onclick="app.confirmStep(${stepIndex})">
            → 確認して次へ進む
          </button>
        `;
      }
    } else {
      excludeContainer.innerHTML = '';
    }
  }

  getTypeBadge(type) {
    const map = { 'エピック': 'badge-info', 'バグ': 'badge-danger', 'QA': 'badge-neutral', 'Feature': 'badge-warning' };
    return map[type] || 'badge-neutral';
  }

  toggleExcludePreview(stepId) {
    if (this.expandedExcludes.has(stepId)) {
      this.expandedExcludes.delete(stepId);
    } else {
      this.expandedExcludes.add(stepId);
    }
    this.updateDecisionSteps();
  }

  // ===== Step Navigation =====
  toggleStep(stepIndex) {
    if (stepIndex <= this.selections.length) {
      this.currentStepIndex = stepIndex;
      this.selections = this.selections.slice(0, stepIndex);
      this.expandedExcludes.clear();
      this.updateAll();
    }
  }

  selectOption(stepIndex, optionIndex) {
    this.selections[stepIndex] = {
      stepId: DECISION_TREE.steps[stepIndex].id,
      optionIndex: optionIndex
    };
    
    this.selections = this.selections.slice(0, stepIndex + 1);
    this.expandedExcludes.add(DECISION_TREE.steps[stepIndex].id); // auto-open exclude preview
    
    // Stay on same step to show exclude preview — user must click confirm
    this.updateAll();
  }

  confirmStep(stepIndex) {
    if (stepIndex < DECISION_TREE.steps.length - 1) {
      this.currentStepIndex = stepIndex + 1;
      this.expandedExcludes.clear();
      this.updateAll();
    } else {
      this.expandedExcludes.clear();
      this.updateAll();
      setTimeout(() => {
        document.getElementById('results-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 200);
    }
  }

  // ===== Reset =====
  renderResetButton() {
    const container = document.getElementById('reset-container');
    container.innerHTML = `
      <button class="reset-btn" onclick="app.reset()">
        ← フィルターをリセット
      </button>
    `;
  }

  reset() {
    this.selections = [];
    this.currentStepIndex = 0;
    this.expandedItems.clear();
    this.expandedExcludes.clear();
    this.updateAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ===== Filtering =====
  getItemsAtStep(stepIndex) {
    return applyFilters(this.items, this.selections.slice(0, stepIndex));
  }

  getFilteredItems() {
    const items = applyFilters(this.items, this.selections);
    items.sort((a, b) => a.summary.localeCompare(b.summary));
    return items;
  }

  // ===== Results =====
  renderResults() {}

  updateResults() {
    const container = document.getElementById('results-section');
    const filtered = this.getFilteredItems();
    
    container.innerHTML = `
      <div class="results-header">
        <h2>フィルタ結果</h2>
        <div class="results-count">
          <span>${filtered.length}</span> / ${this.items.length} 件
          ${this.items.length - filtered.length > 0 
            ? `<span class="results-excluded">(${this.items.length - filtered.length} 件除外)</span>` 
            : ''}
        </div>
      </div>
      <div class="export-bar">
        <button class="export-btn" onclick="app.downloadCSV()">
          ↓ CSVダウンロード
        </button>
        <button class="export-btn export-btn-sheets" onclick="app.exportToSheets()">
          ↗ Google Sheetsに書き出し
        </button>
      </div>
      <div class="sheets-config" id="sheets-config" style="display:none">
        <div class="sheets-form">
          <label>スプレッドシートID:</label>
          <input type="text" id="sheets-id" value="1wZtTEa2awwaLkV8NwJvFcgBjz625pjFOy8poBLimhqk" placeholder="URLからIDをコピー" />
          <label>シート名:</label>
          <input type="text" id="sheets-tab" value="Dogfooding_filtered" placeholder="新しいシート名" />

          <button class="export-btn export-btn-sheets" onclick="app.sendToSheets()">送信</button>
          <div id="sheets-status"></div>
        </div>
      </div>
      <div class="item-list" id="item-list">
        ${filtered.length === 0 
          ? `<div class="empty-state">
               <div class="empty-icon">—</div>
               <h3>該当する項目がありません</h3>
               <p>フィルタ条件を変更してみてください</p>
             </div>`
          : filtered.map(item => this.renderItemCard(item)).join('')
        }
      </div>
    `;
  }

  // ===== Export =====
  
  /**
   * 10 columns:
   * PIC(空), Title, ID(リンク), isTenantConfiguable(CB), Tenant, ManabieSupport(CB), Memo(空), onPreProd(CB), isOK, Findings
   */
  toExportRows() {
    const filtered = this.getFilteredItems();
    return filtered.map(item => ({
      PIC: '',
      Title: item.summary || '',
      ID: item.issueKey || '',
      isTenantConfiguable: false,
      Tenant: item.partners.join(', '),
      ManabieSupport: false,
      Memo: '',
      onPreProd: false,
      isOK: '',
      Findings: '',
    }));
  }

  getExcludedWithReasons() {
    const excluded = [];
    let currentItems = [...this.items];
    for (const sel of this.selections) {
      const step = DECISION_TREE.steps.find(s => s.id === sel.stepId);
      if (!step) continue;
      const opt = step.options[sel.optionIndex];
      if (!opt) continue;
      const removedHere = currentItems.filter(opt.excludeFilter);
      removedHere.forEach(item => {
        excluded.push({
          issueKey: item.issueKey,
          title: item.summary,
          reason: `Step: ${step.question} → ${opt.label}`,
          issueType: item.issueType,
          systems: item.systems.join(', '),
        });
      });
      currentItems = currentItems.filter(opt.filter);
    }
    return excluded;
  }

  downloadCSV() {
    const rows = this.toExportRows();
    const headers = ['PIC', 'Title', 'ID', 'isTenantConfiguable', 'Tenant', 'ManabieSupport', 'Memo', 'onPreProd', 'isOK', 'Findings'];
    const csvLines = [headers.join(',')];
    rows.forEach(row => {
      csvLines.push([
        row.PIC, row.Title, row.ID,
        row.isTenantConfiguable ? 'TRUE' : 'FALSE', row.Tenant,
        row.ManabieSupport ? 'TRUE' : 'FALSE', row.Memo,
        row.onPreProd ? 'TRUE' : 'FALSE', row.isOK, row.Findings
      ].map(v => `"${(v || '').toString().replace(/"/g, '""')}"`).join(','));
    });
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dogfooding_filtered_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  exportToSheets() {
    const config = document.getElementById('sheets-config');
    config.style.display = config.style.display === 'none' ? 'block' : 'none';
  }

  async sendToSheets() {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbzE-FAWyIUC-BKUVM0tKQO9Q5VahFl9fWSGYKXLo8Ib2AivQobAw_DCShqXpWH26HNb/exec';
    const sheetId = document.getElementById('sheets-id').value.trim();
    const tabName = document.getElementById('sheets-tab').value.trim();
    const statusEl = document.getElementById('sheets-status');
    statusEl.innerHTML = '<span class="upload-loading">送信中...</span>';
    const rows = this.toExportRows();
    const excludedItems = this.getExcludedWithReasons();
    const headers = ['PIC', 'Title', 'ID', 'isTenantConfiguable', 'Tenant', 'ManabieSupport', 'Memo', 'onPreProd', 'isOK', 'Findings'];
    const data = rows.map(r => [r.PIC, r.Title, r.ID, r.isTenantConfiguable, r.Tenant, r.ManabieSupport, r.Memo, r.onPreProd, r.isOK, r.Findings]);
    const excludedData = excludedItems.map(ex => [ex.reason, ex.title, ex.issueKey, ex.issueType, ex.systems, '', '', '', '', '']);
    try {
      const res = await fetch(gasUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetId: sheetId,
          sheetName: tabName,
          headers: headers,
          data: data,
          excludedHeaders: ['除外理由', 'タイトル', 'ID', '課題タイプ', 'Type of System'],
          excludedData: excludedData,
          hyperlinkCol: 2,
          checkboxCols: [3, 5, 7, 8]
        })
      });
      statusEl.innerHTML = '<span class="upload-success">→ 送信完了（Google Sheetsを確認してください）</span>';
    } catch (err) {
      statusEl.innerHTML = `<span class="upload-error">${err.message}</span>`;
    }
  }

  renderItemCard(item) {
    const isExpanded = this.expandedItems.has(item.issueKey);
    
    let statusBadges = [];
    
    // Issue type badge
    statusBadges.push(`<span class="badge ${this.getTypeBadge(item.issueType)}">${this.escapeHtml(item.issueType)}</span>`);
    
    // Status badge
    const statusColors = {
      'Ready for QA': 'badge-success', 'in QA': 'badge-success',
      'Ready for Release': 'badge-success', 'Ready for Internal UAT': 'badge-success',
      '完了': 'badge-info', 'クローズ': 'badge-info',
      'In Development': 'badge-warning', '進行中': 'badge-warning',
    };
    statusBadges.push(`<span class="badge ${statusColors[item.status] || 'badge-neutral'}">${this.escapeHtml(item.status)}</span>`);
    
    // Systems badge
    if (item.systems.length > 0) {
      statusBadges.push(`<span class="badge badge-system">${item.systems.join(', ')}</span>`);
    }
    
    // Partners
    if (item.partners.length > 0) {
      statusBadges.push(`<span class="badge badge-partner">${item.partners.map(p => this.escapeHtml(p)).join(', ')}</span>`);
    }
    
    // Release note indicator
    const hasRN = item.releaseNote?.titleJP?.trim();
    if (hasRN) {
      statusBadges.push('<span class="badge badge-success">📝 RN済</span>');
    }

    // Status indicator color
    let statusClass = 'status-ok';
    if (['In Development', '進行中'].includes(item.status)) statusClass = 'status-warning';
    else if (['Ready for Development', 'Ready for Breakdown', '新規', 'In Product Refinement'].includes(item.status)) statusClass = 'status-not-ok';

    // Details content
    let detailBlocks = '';
    
    if (item.assignee) {
      detailBlocks += `<div class="detail-block"><div class="detail-label">担当者</div><div class="detail-value">${this.escapeHtml(item.assignee)}</div></div>`;
    }
    if (item.partners.length > 0) {
      detailBlocks += `<div class="detail-block"><div class="detail-label">パートナー</div><div class="detail-value">${item.partners.map(p => this.escapeHtml(p)).join(', ')}</div></div>`;
    }
    if (item.systems.length > 0) {
      detailBlocks += `<div class="detail-block"><div class="detail-label">Type of System</div><div class="detail-value">${item.systems.join(', ')}</div></div>`;
    }
    if (item.labels.length > 0) {
      detailBlocks += `<div class="detail-block"><div class="detail-label">ラベル</div><div class="detail-value">${item.labels.map(l => `<span class="badge badge-neutral">${this.escapeHtml(l)}</span>`).join(' ')}</div></div>`;
    }
    if (hasRN) {
      detailBlocks += `<div class="detail-block full-width"><div class="detail-label">📝 リリースノート: ${this.escapeHtml(item.releaseNote.categoryJP || '')}</div><div class="detail-value"><strong>${this.escapeHtml(item.releaseNote.titleJP)}</strong></div></div>`;
      if (item.releaseNote.internalJP) {
        detailBlocks += `<div class="detail-block full-width"><div class="detail-label">内部RN (JP)</div><div class="detail-value">${this.linkify(this.escapeHtml(item.releaseNote.internalJP))}</div></div>`;
      }
    }

    return `
      <div class="item-card ${isExpanded ? 'expanded' : ''}" id="item-${item.issueKey}">
        <div class="item-main" onclick="app.toggleItem('${item.issueKey}')">
          <div class="item-status-indicator ${statusClass}"></div>
          <div class="item-content">
            <div class="item-title">${this.highlightBrackets(item.summary)}</div>
            <div class="item-meta">
              <a href="https://manabie.atlassian.net/browse/${item.issueKey}" target="_blank" rel="noopener" class="item-id" onclick="event.stopPropagation()">${item.issueKey}</a>
              ${item.assignee ? `<span class="item-pic">${this.escapeHtml(item.assignee)}</span>` : ''}
            </div>
          </div>
          <div class="item-badges">
            ${statusBadges.join('')}
          </div>
          <div class="expand-icon">▼</div>
        </div>
        <div class="item-details">
          <div class="detail-grid">
            ${detailBlocks || '<div class="detail-block full-width"><div class="detail-value empty">詳細情報なし</div></div>'}
          </div>
        </div>
      </div>
    `;
  }

  toggleItem(id) {
    if (this.expandedItems.has(id)) {
      this.expandedItems.delete(id);
    } else {
      this.expandedItems.add(id);
    }
    this.updateResults();
  }

  // ===== Utility =====
  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  linkify(text) {
    const urlRegex = /(https?:\/\/[^\s<]+)/g;
    return text.replace(urlRegex, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  highlightBrackets(str) {
    const escaped = this.escapeHtml(str);
    const tagColors = [
      '#e06c75', '#61afef', '#c678dd', '#98c379', '#e5c07b',
      '#56b6c2', '#d19a66', '#ff6b9d', '#7ec8e3', '#c3a6ff',
      '#f0a8d0', '#87ceeb', '#dda0dd', '#ffd700', '#20b2aa',
    ];
    return escaped.replace(/\[([^\]]+)\]/g, (match, inner) => {
      let hash = 0;
      for (let i = 0; i < inner.length; i++) {
        hash = ((hash << 5) - hash) + inner.charCodeAt(i);
        hash |= 0;
      }
      const color = tagColors[Math.abs(hash) % tagColors.length];
      return `<span class="bracket-tag" style="color:${color}">[${inner}]</span>`;
    });
  }

  // ===== Master Update =====
  updateAll() {
    this.updateProgressBar();
    this.updateDecisionSteps();
    this.updateResults();
  }
}

// Global reference
document.addEventListener('DOMContentLoaded', () => {
  window.app = new DogfoodingApp();
  window.app.init();
});
