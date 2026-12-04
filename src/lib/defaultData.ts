import { Subject, SyllabusTopic } from './types';

export const SUBJECTS: Subject[] = [
  {
    id: 'sub-quant',
    name: 'Quantitative Aptitude',
    code: 'quant',
    color: '#3b82f6',
    bgLight: 'bg-blue-50 text-blue-700 border-blue-200',
    bgDark: 'dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    border: 'border-blue-500',
    icon: 'Calculator',
    description: 'High-scoring section covering arithmetic, DI, calculations and numerical ability.'
  },
  {
    id: 'sub-reasoning',
    name: 'Reasoning',
    code: 'reasoning',
    color: '#10b981',
    bgLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    bgDark: 'dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    border: 'border-emerald-500',
    icon: 'Brain',
    description: 'Puzzles, arrangements, logical deductions, input-output and analytical reasoning.'
  },
  {
    id: 'sub-english',
    name: 'English Language',
    code: 'english',
    color: '#f59e0b',
    bgLight: 'bg-amber-50 text-amber-700 border-amber-200',
    bgDark: 'dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    border: 'border-amber-500',
    icon: 'BookOpen',
    description: 'Comprehension, grammar rules, vocabulary, cloze tests and sentence rearrangement.'
  }
];

export const PREDEFINED_SYLLABUS: SyllabusTopic[] = [
  // A. Maths / Quantitative Aptitude (22 topics)
  { id: 'quant-vedic-maths', subjectCode: 'quant', name: 'Vedic Maths', orderIndex: 1, defaultTargetQuestions: 150, defaultTotalClasses: 5 },
  { id: 'quant-simplification-approximation', subjectCode: 'quant', name: 'Simplification & Approximation', orderIndex: 2, defaultTargetQuestions: 250, defaultTotalClasses: 8 },
  { id: 'quant-number-series', subjectCode: 'quant', name: 'Number Series', orderIndex: 3, defaultTargetQuestions: 200, defaultTotalClasses: 7 },
  { id: 'quant-linear-quadratic-cubic', subjectCode: 'quant', name: 'Linear, Quadratic & Cubic Equations', orderIndex: 4, defaultTargetQuestions: 180, defaultTotalClasses: 5 },
  { id: 'quant-percentage', subjectCode: 'quant', name: 'Percentage', orderIndex: 5, defaultTargetQuestions: 250, defaultTotalClasses: 15 },
  { id: 'quant-ratio-proportion', subjectCode: 'quant', name: 'Ratio & Proportion', orderIndex: 6, defaultTargetQuestions: 180, defaultTotalClasses: 6 },
  { id: 'quant-problems-on-ages', subjectCode: 'quant', name: 'Problems on Ages', orderIndex: 7, defaultTargetQuestions: 120, defaultTotalClasses: 3 },
  { id: 'quant-mixtures-alligation', subjectCode: 'quant', name: 'Mixtures & Alligation', orderIndex: 8, defaultTargetQuestions: 180, defaultTotalClasses: 7 },
  { id: 'quant-profit-loss-discount', subjectCode: 'quant', name: 'Profit, Loss & Discount', orderIndex: 9, defaultTargetQuestions: 220, defaultTotalClasses: 11 },
  { id: 'quant-partnership', subjectCode: 'quant', name: 'Partnership', orderIndex: 10, defaultTargetQuestions: 120, defaultTotalClasses: 4 },
  { id: 'quant-average', subjectCode: 'quant', name: 'Average', orderIndex: 11, defaultTargetQuestions: 150, defaultTotalClasses: 5 },
  { id: 'quant-ap-gp', subjectCode: 'quant', name: 'AP & GP', orderIndex: 12, defaultTargetQuestions: 120, defaultTotalClasses: 4 },
  { id: 'quant-si-ci', subjectCode: 'quant', name: 'SI & CI', orderIndex: 13, defaultTargetQuestions: 200, defaultTotalClasses: 9 },
  { id: 'quant-time-work-wages', subjectCode: 'quant', name: 'Time, Work & Wages', orderIndex: 14, defaultTargetQuestions: 200, defaultTotalClasses: 9 },
  { id: 'quant-may-2026-strategy', subjectCode: 'quant', name: 'May 2026 Strategy for YesOfficer Students', orderIndex: 15, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'quant-number-system', subjectCode: 'quant', name: 'Number System', orderIndex: 16, defaultTargetQuestions: 180, defaultTotalClasses: 7 },
  { id: 'quant-pipes-cistern', subjectCode: 'quant', name: 'Pipes & Cistern', orderIndex: 17, defaultTargetQuestions: 120, defaultTotalClasses: 4 },
  { id: 'quant-time-speed-distance', subjectCode: 'quant', name: 'Time Speed Distance', orderIndex: 18, defaultTargetQuestions: 250, defaultTotalClasses: 17 },
  { id: 'quant-mensuration-2d-3d', subjectCode: 'quant', name: 'Mensuration 2D & 3D', orderIndex: 19, defaultTargetQuestions: 180, defaultTotalClasses: 7 },
  { id: 'quant-boats-stream', subjectCode: 'quant', name: 'Boats & Stream', orderIndex: 20, defaultTargetQuestions: 150, defaultTotalClasses: 5 },
  { id: 'quant-permutation-combination-prob', subjectCode: 'quant', name: 'Permutation, Combination & Probability', orderIndex: 21, defaultTargetQuestions: 180, defaultTotalClasses: 9 },
  { id: 'quant-maths-doubt-session', subjectCode: 'quant', name: 'Maths Doubt Session', orderIndex: 22, defaultTargetQuestions: 100, defaultTotalClasses: 4 },

  // B. Reasoning (17 topics)
  { id: 'reas-coding-decoding', subjectCode: 'reasoning', name: 'Coding Decoding', orderIndex: 1, defaultTargetQuestions: 150, defaultTotalClasses: 3 },
  { id: 'reas-inequality', subjectCode: 'reasoning', name: 'Inequality', orderIndex: 2, defaultTargetQuestions: 180, defaultTotalClasses: 6 },
  { id: 'reas-alphanumeric-series', subjectCode: 'reasoning', name: 'Alphanumeric Series', orderIndex: 3, defaultTargetQuestions: 120, defaultTotalClasses: 2 },
  { id: 'reas-number-test', subjectCode: 'reasoning', name: 'Number Test', orderIndex: 4, defaultTargetQuestions: 100, defaultTotalClasses: 2 },
  { id: 'reas-alphabet-test', subjectCode: 'reasoning', name: 'Alphabet Test', orderIndex: 5, defaultTargetQuestions: 100, defaultTotalClasses: 2 },
  { id: 'reas-blood-relation', subjectCode: 'reasoning', name: 'Blood Relation', orderIndex: 6, defaultTargetQuestions: 150, defaultTotalClasses: 4 },
  { id: 'reas-direction-distance', subjectCode: 'reasoning', name: 'Direction & Distance', orderIndex: 7, defaultTargetQuestions: 120, defaultTotalClasses: 2 },
  { id: 'reas-syllogism', subjectCode: 'reasoning', name: 'Syllogism', orderIndex: 8, defaultTargetQuestions: 200, defaultTotalClasses: 5 },
  { id: 'reas-order-ranking', subjectCode: 'reasoning', name: 'Order & Ranking', orderIndex: 9, defaultTargetQuestions: 150, defaultTotalClasses: 4 },
  { id: 'reas-puzzle-master', subjectCode: 'reasoning', name: 'Puzzle Master', orderIndex: 10, defaultTargetQuestions: 500, defaultTotalClasses: 44 },
  { id: 'reas-puzzle-seating-demo', subjectCode: 'reasoning', name: 'Puzzle & Seating Arrangement Demo Class', orderIndex: 11, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'reas-mixed-practice-set-1', subjectCode: 'reasoning', name: 'Mixed Practice Set - 1', orderIndex: 12, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'reas-mixed-practice-set-2', subjectCode: 'reasoning', name: 'Mixed Practice Set - 2', orderIndex: 13, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'reas-mixed-practice-set-3', subjectCode: 'reasoning', name: 'MIXED PRACTICE SET-3', orderIndex: 14, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'reas-mixed-practice-set-4', subjectCode: 'reasoning', name: 'MIXED PRACTICE SET-4', orderIndex: 15, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'reas-practice-set-5', subjectCode: 'reasoning', name: 'Practice Set - 5', orderIndex: 16, defaultTargetQuestions: 50, defaultTotalClasses: 1 },
  { id: 'reas-doubt-session', subjectCode: 'reasoning', name: 'Reasoning Doubt Session', orderIndex: 17, defaultTargetQuestions: 100, defaultTotalClasses: 3 },

  // C. English Language (15 topics)
  { id: 'eng-01', subjectCode: 'english', name: 'Reading Comprehension', orderIndex: 1, defaultTargetQuestions: 200 },
  { id: 'eng-02', subjectCode: 'english', name: 'Error Detection', orderIndex: 2, defaultTargetQuestions: 250 },
  { id: 'eng-03', subjectCode: 'english', name: 'Vocabulary', orderIndex: 3, defaultTargetQuestions: 300 },
  { id: 'eng-04', subjectCode: 'english', name: 'Phrase Replacement', orderIndex: 4, defaultTargetQuestions: 150 },
  { id: 'eng-05', subjectCode: 'english', name: 'Sentence Improvement', orderIndex: 5, defaultTargetQuestions: 150 },
  { id: 'eng-06', subjectCode: 'english', name: 'Para Jumbles', orderIndex: 6, defaultTargetQuestions: 150 },
  { id: 'eng-07', subjectCode: 'english', name: 'Cloze Test', orderIndex: 7, defaultTargetQuestions: 150 },
  { id: 'eng-08', subjectCode: 'english', name: 'Spelling Errors', orderIndex: 8, defaultTargetQuestions: 120 },
  { id: 'eng-09', subjectCode: 'english', name: 'Fill in the Blanks', orderIndex: 9, defaultTargetQuestions: 150 },
  { id: 'eng-10', subjectCode: 'english', name: 'Column-Based Fillers', orderIndex: 10, defaultTargetQuestions: 120 },
  { id: 'eng-11', subjectCode: 'english', name: 'Sentence Connectors', orderIndex: 11, defaultTargetQuestions: 120 },
  { id: 'eng-12', subjectCode: 'english', name: 'Word Replacement', orderIndex: 12, defaultTargetQuestions: 120 },
  { id: 'eng-13', subjectCode: 'english', name: 'Word Usage', orderIndex: 13, defaultTargetQuestions: 120 },
  { id: 'eng-14', subjectCode: 'english', name: 'Sentence Rearrangement', orderIndex: 14, defaultTargetQuestions: 120 },
  { id: 'eng-15', subjectCode: 'english', name: 'Sentence Completion', orderIndex: 15, defaultTargetQuestions: 120 },
];

