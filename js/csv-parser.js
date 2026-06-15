// ===== Jira CSV Parser (ブラウザ側) =====
// CSVをパースしてDOGFOODING_ITEMSと同じ形式に変換する

/**
 * Jira CSV のヘッダーからカラムインデックスを自動検出する
 */
function findColumnIndices(headers) {
  const indices = {};
  
  // Track duplicate column names (Jira exports have multiple columns with same name)
  const seen = {};
  
  headers.forEach((h, i) => {
    const name = h.trim();
    if (!seen[name]) seen[name] = 0;
    seen[name]++;
    
    // Primary fields
    if (name === '要約' || name === 'Summary') indices.summary = i;
    if (name === '課題キー' || name === 'Issue key') indices.issueKey = i;
    if (name === '課題タイプ' || name === 'Issue Type') indices.issueType = i;
    if (name === 'ステータス' || name === 'Status') {
      if (!indices.status) indices.status = i;
    }
    if (name === '担当者' || name === 'Assignee') {
      if (!indices.assignee) indices.assignee = i;
    }
    
    // Labels (may appear multiple times)
    if (name === 'ラベル' || name === 'Labels') {
      if (!indices.labels) indices.labels = [];
      indices.labels.push(i);
    }
    
    // Custom fields - search by pattern
    const lowerName = name.toLowerCase();
    
    if (lowerName.includes('deployed to pre-prod date')) {
      indices.deployedPreProd = i;
    }
    if (lowerName.includes('deployed to staging date')) {
      indices.deployedStaging = i;
    }
    if (lowerName.includes('partner name') && !lowerName.includes('deprecated')) {
      if (!indices.partners) indices.partners = [];
      indices.partners.push(i);
    }
    if (lowerName.includes('type of system') && !lowerName.includes('deprecated')) {
      if (!indices.systems) indices.systems = [];
      indices.systems.push(i);
    }
    if (lowerName.includes('release note (external): description (jp)')) {
      indices.rnExternalJP = i;
    }
    if (lowerName.includes('release note (internal): description (en)')) {
      indices.rnInternalEN = i;
    }
    if (lowerName.includes('release note (internal): description (jp)')) {
      indices.rnInternalJP = i;
    }
    if (lowerName.includes('release note (internal): remarks')) {
      indices.rnRemarks = i;
    }
    if (lowerName.includes('release note: category (jp)')) {
      indices.rnCategoryJP = i;
    }
    if (lowerName.includes('release note: title (jp)')) {
      indices.rnTitleJP = i;
    }
  });
  
  return indices;
}

/**
 * Parse a single CSV row into our item format
 */
function parseRow(row, idx) {
  const get = (colIndex) => {
    if (colIndex === undefined || colIndex === null) return '';
    return (row[colIndex] || '').trim();
  };
  
  const getMulti = (colIndices) => {
    if (!colIndices || !Array.isArray(colIndices)) return [];
    const vals = [];
    colIndices.forEach(ci => {
      const v = get(ci);
      if (v && !vals.includes(v)) vals.push(v);
    });
    return vals;
  };

  return {
    summary: get(idx.summary),
    issueKey: get(idx.issueKey),
    issueType: get(idx.issueType),
    status: get(idx.status),
    assignee: get(idx.assignee),
    labels: getMulti(idx.labels),
    deployedPreProd: get(idx.deployedPreProd),
    deployedStaging: get(idx.deployedStaging),
    systems: getMulti(idx.systems),
    partners: getMulti(idx.partners),
    releaseNote: {
      externalJP: get(idx.rnExternalJP),
      internalEN: get(idx.rnInternalEN),
      internalJP: get(idx.rnInternalJP),
      remarks: get(idx.rnRemarks),
      categoryJP: get(idx.rnCategoryJP),
      titleJP: get(idx.rnTitleJP),
    }
  };
}

// No pre-filtering — all filtering is done step-by-step in the UI

/**
 * Main entry: parse CSV text and return filtered items
 */
function parseJiraCSV(csvText) {
  return new Promise((resolve, reject) => {
    Papa.parse(csvText, {
      skipEmptyLines: true,
      complete: function(results) {
        if (results.errors.length > 0) {
          console.warn('CSV parse warnings:', results.errors.slice(0, 5));
        }
        
        const rows = results.data;
        if (rows.length < 2) {
          reject(new Error('CSVにデータが見つかりません'));
          return;
        }
        
        const headers = rows[0];
        const idx = findColumnIndices(headers);
        
        // Validate required columns
        if (idx.issueKey === undefined) {
          reject(new Error('課題キー (Issue key) カラムが見つかりません'));
          return;
        }
        
        // Parse all data rows
        const allItems = [];
        for (let i = 1; i < rows.length; i++) {
          const item = parseRow(rows[i], idx);
          if (item.issueKey) {
            allItems.push(item);
          }
        }
        
        resolve({
          allCount: allItems.length,
          items: allItems,
          columnMapping: idx
        });
      },
      error: function(err) {
        reject(new Error('CSVパースエラー: ' + err.message));
      }
    });
  });
}

/**
 * Initialize file upload handlers
 */
function initFileUpload() {
  const uploadBox = document.getElementById('upload-box');
  const csvInput = document.getElementById('csv-input');
  const statusEl = document.getElementById('upload-status');
  
  // Click handler
  csvInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFile(file);
  });
  
  // Drag & drop
  uploadBox.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadBox.classList.add('drag-over');
  });
  
  uploadBox.addEventListener('dragleave', () => {
    uploadBox.classList.remove('drag-over');
  });
  
  uploadBox.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadBox.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  });
}

async function handleFile(file) {
  const statusEl = document.getElementById('upload-status');
  
  if (!file.name.endsWith('.csv')) {
    statusEl.innerHTML = '<span class="upload-error">CSV ファイルを選択してください</span>';
    return;
  }
  
  statusEl.innerHTML = '<span class="upload-loading">読み込み中...</span>';
  
  try {
    const text = await file.text();
    const result = await parseJiraCSV(text);
    
    statusEl.innerHTML = `
      <span class="upload-success">
        <strong>${file.name}</strong> — ${result.allCount} 件
      </span>
    `;
    
    // Update the app with new data
    if (window.app) {
      window.app.loadData(result.items, file.name);
    }
  } catch (err) {
    statusEl.innerHTML = `<span class="upload-error">${err.message}</span>`;
    console.error(err);
  }
}

// Auto-init on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  initFileUpload();
});
