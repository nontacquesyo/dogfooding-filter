// デシジョンツリーの定義 (v3.1 - ステップごとの除外フィルタ方式)
// 各ステップで「何が除外されるか」を確認しながら絞り込む

const DECISION_TREE = {
  steps: [
    {
      id: "issueType",
      question: "課題タイプで絞り込み",
      description: "対象とする課題タイプを選択します。",
      icon: "☰",
      options: [
        {
          label: "バグを除外",
          description: "バグチケットを除外します",
          filter: item => item.issueType !== 'バグ',
          excludeFilter: item => item.issueType === 'バグ',
          badgeClass: "badge-danger"
        },
        {
          label: "QAタスクを除外",
          description: "QAタスクを除外します",
          filter: item => item.issueType !== 'QA',
          excludeFilter: item => item.issueType === 'QA',
          badgeClass: "badge-neutral"
        },
        {
          label: "バグ + QA を除外",
          description: "バグとQAタスクを両方除外します",
          filter: item => item.issueType !== 'バグ' && item.issueType !== 'QA',
          excludeFilter: item => item.issueType === 'バグ' || item.issueType === 'QA',
          badgeClass: "badge-warning"
        },
        {
          label: "エピックのみ残す",
          description: "エピックだけに絞ります",
          filter: item => item.issueType === 'エピック',
          excludeFilter: item => item.issueType !== 'エピック',
          badgeClass: "badge-info"
        },
        {
          label: "除外しない（全て残す）",
          description: "何も除外しません",
          filter: () => true,
          excludeFilter: () => false,
          badgeClass: "badge-neutral"
        }
      ]
    },
    {
      id: "system",
      question: "Type of System で絞り込み",
      description: "ERP専用チケットなど、システムタイプで絞り込みます。",
      icon: "⊞",
      options: [
        {
          label: "ERP専用を除外",
          description: "Type of System が ERP のみのチケットを除外（LMS/Platform/AI/Bothを含むものは残す）",
          filter: item => {
            if (!item.systems || item.systems.length === 0) return true;
            const hasERP = item.systems.some(s => s.includes('ERP'));
            const hasOther = item.systems.some(s =>
              s === 'LMS' || s === 'Platform' || s === 'AI' || s.includes('Both')
            );
            return !(hasERP && !hasOther);
          },
          excludeFilter: item => {
            if (!item.systems || item.systems.length === 0) return false;
            const hasERP = item.systems.some(s => s.includes('ERP'));
            const hasOther = item.systems.some(s =>
              s === 'LMS' || s === 'Platform' || s === 'AI' || s.includes('Both')
            );
            return hasERP && !hasOther;
          },
          badgeClass: "badge-danger"
        },
        {
          label: "LMS のみ残す",
          description: "Type of System に LMS を含むチケットのみ残す",
          filter: item => {
            if (!item.systems || item.systems.length === 0) return false;
            return item.systems.some(s => s === 'LMS' || s.includes('Both'));
          },
          excludeFilter: item => {
            if (!item.systems || item.systems.length === 0) return true;
            return !item.systems.some(s => s === 'LMS' || s.includes('Both'));
          },
          badgeClass: "badge-info"
        },
        {
          label: "除外しない（全て残す）",
          description: "何も除外しません",
          filter: () => true,
          excludeFilter: () => false,
          badgeClass: "badge-neutral"
        }
      ]
    },
    {
      id: "titleKeyword",
      question: "タイトルキーワードで絞り込み",
      description: "タイトルに [ERPv2] 等のキーワードを含むチケットを除外します。",
      icon: "⊘",
      options: [
        {
          label: "[ERPv2] を除外",
          description: "タイトルに [ERPv2] を含むチケットを除外",
          filter: item => !item.summary.includes('[ERPv2]'),
          excludeFilter: item => item.summary.includes('[ERPv2]'),
          badgeClass: "badge-danger"
        },
        {
          label: "[ERP] を含むものすべて除外",
          description: "タイトルに [ERP を含むチケットをすべて除外",
          filter: item => !/\[ERP/.test(item.summary),
          excludeFilter: item => /\[ERP/.test(item.summary),
          badgeClass: "badge-danger"
        },
        {
          label: "除外しない（全て残す）",
          description: "何も除外しません",
          filter: () => true,
          excludeFilter: () => false,
          badgeClass: "badge-neutral"
        }
      ]
    }
  ]
};

function applyFilters(items, selections) {
  let filtered = [...items];
  for (const sel of selections) {
    const step = DECISION_TREE.steps.find(s => s.id === sel.stepId);
    if (!step) continue;
    const option = step.options[sel.optionIndex];
    if (option) {
      filtered = filtered.filter(option.filter);
    }
  }
  return filtered;
}

function getExcludedItems(items, step, optionIndex) {
  const option = step.options[optionIndex];
  if (!option || !option.excludeFilter) return [];
  return items.filter(option.excludeFilter);
}

function getStats(items) {
  const partnerSet = new Set();
  items.forEach(i => (i.partners || []).forEach(p => partnerSet.add(p)));
  const systemSet = new Set();
  items.forEach(i => (i.systems || []).forEach(s => systemSet.add(s)));
  const typeCounts = {};
  items.forEach(i => {
    typeCounts[i.issueType] = (typeCounts[i.issueType] || 0) + 1;
  });
  return {
    total: items.length,
    typeCounts,
    systems: [...systemSet].sort(),
    partners: partnerSet.size,
    hasReleaseNote: items.filter(i => i.releaseNote?.titleJP?.trim()).length,
  };
}
