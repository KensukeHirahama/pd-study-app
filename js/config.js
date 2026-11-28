// 定数(試験の形式・マイルストーンの既定値など)
export const EXAM_IDS = ['PD-M', 'PD-D', 'PD-S'];
export const EXAM_LABEL = { 'PD-M': 'PD-M(マネジメント)', 'PD-D': 'PD-D(データ・AI)', 'PD-S': 'PD-S(システム)', A1: '3区分共通' };
export const PASS_LINE = 0.6; // 仮の合格ライン(IPAは新試験の合格基準を未発表。現行の高度試験と同じ各科目60%を仮置き)

// 本番形式の模試(IPA公表の問題数・制限時間)
export const MOCK_SPEC = {
  a1: { id: 'a1', title: '科目A-1 本番形式の模試', minutes: 90,
        parts: [{ subject: 'A-1', label: '科目A-1 共通知識', pool: 'a1', count: 60 }] },
  a2b: { id: 'a2b', title: '科目A-2+B 本番形式の模試', minutes: 120,
         parts: [{ subject: 'A-2', label: '科目A-2 専門知識', pool: 'exam', count: 23 },
                 { subject: 'B', label: '科目B 技能', pool: 'b', count: 12 }] },
};
export const FOCUS_SECTIONS = ['A1-23', 'A1-24', 'A1-25', 'A1-26']; // 重点分野(セキュリティ)
export const FOCUS_WEIGHT = 2;

export const CHOICE_LABELS = 'アイウエオカキクケコ'.split('');
export const REVIEW_BATCH = 20; // 復習は1回に最大この問題数
export const CHAPTER_TEST_MAX = 15;

export const MILESTONE_DEFAULTS = [
  { id: 'm1', name: '中間評価1', date: '2027-02-28', target: 40, mocks: ['a1'], desc: '科目A-1の模試' },
  { id: 'm2', name: '中間評価2', date: '2027-05-31', target: 50, mocks: ['a1', 'a2b'], desc: '科目A-1の模試 + 受験区分のA-2・Bの模試' },
  { id: 'd-PD-M', name: '申込締切(PD-M)', date: '2027-08-31', target: 60, exam: 'PD-M', mocks: ['a1', 'a2b'], desc: '全科目の本番形式の模試' },
  { id: 'd-PD-D', name: '申込締切(PD-D)', date: '2027-08-31', target: 60, exam: 'PD-D', mocks: ['a1', 'a2b'], desc: '全科目の本番形式の模試' },
  { id: 'd-PD-S', name: '申込締切(PD-S)', date: '2027-08-31', target: 60, exam: 'PD-S', mocks: ['a1', 'a2b'], desc: '全科目の本番形式の模試' },
];
export const NEAR_DAYS = 14; // 評価日が近いとみなす日数
