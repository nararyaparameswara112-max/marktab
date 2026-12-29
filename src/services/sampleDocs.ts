import type { DocumentTab } from '../types';

export interface SampleQuestion {
  id: string;
  label: string;
  prompt: string;
  expectedAnswer: string;
  yPercent: number;
  hint?: string;
}

export const MATH_SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    id: 'm1',
    label: '1.',
    prompt: 'Solve for x:   3x + 7 = 22',
    expectedAnswer: '5|x=5|x = 5',
    yPercent: 0.255,
    hint: 'Subtract 7 from both sides, then divide by 3.',
  },
  {
    id: 'm2',
    label: '2.',
    prompt: 'What is 3/4 expressed as a decimal?',
    expectedAnswer: '0.75|.75',
    yPercent: 0.395,
  },
  {
    id: 'm3',
    label: '3.',
    prompt: 'Calculate the area of a rectangle with width 8 cm and height 6 cm.',
    expectedAnswer: '48|48 cm2|48 cm²|48 square cm',
    yPercent: 0.545,
  },
  {
    id: 'm4',
    label: '4.',
    prompt: 'Simplify:   2(x + 5) − x   when x = 4',
    expectedAnswer: '14',
    yPercent: 0.695,
  },
];

export const SCIENCE_SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    id: 's1',
    label: '1.',
    prompt: 'What powerhouse organelle generates most ATP in eukaryotic cells?',
    expectedAnswer: 'mitochondria|mitochondrion',
    yPercent: 0.26,
  },
  {
    id: 's2',
    label: '2.',
    prompt: 'Chemical symbol for Sodium on the periodic table:',
    expectedAnswer: 'Na',
    yPercent: 0.405,
  },
  {
    id: 's3',
    label: '3.',
    prompt: 'Which gas do plants absorb from the air during photosynthesis?',
    expectedAnswer: 'carbon dioxide|CO2|co₂',
    yPercent: 0.55,
  },
  {
    id: 's4',
    label: '4.',
    prompt: 'At standard pressure, at what temperature (°C) does pure water boil?',
    expectedAnswer: '100|100°C|100 C|100 degrees',
    yPercent: 0.695,
  },
];

export function createInitialSampleTabs(): DocumentTab[] {
  const now = Date.now();
  return [
    {
      id: 'sample-math',
      name: 'Algebra_Practice.pdf',
      kind: 'sample',
      sampleId: 'math',
      size: 142_300,
      createdAt: now,
      pageCount: 1,
      currentPage: 1,
      zoom: 1,
      pageTexts: {
        0: MATH_SAMPLE_QUESTIONS.map((q) => `${q.label} ${q.prompt}`).join('\n'),
      },
      boxes: [
        {
          id: 'box-m1',
          pageIndex: 0,
          x: 0.58,
          y: 0.25,
          w: 0.24,
          h: 0.054,
          text: '5',
          expectedAnswer: MATH_SAMPLE_QUESTIONS[0].expectedAnswer,
          fontSize: 15,
          grade: {
            verdict: 'correct',
            question: '3x + 7 = 22',
            feedback: 'Spot on! 3(5) + 7 = 22.',
            correction: null,
            checkedBy: 'answerKey',
            checkedAt: now,
          },
        },
        {
          id: 'box-m2',
          pageIndex: 0,
          x: 0.58,
          y: 0.39,
          w: 0.24,
          h: 0.054,
          text: '0.70',
          expectedAnswer: MATH_SAMPLE_QUESTIONS[1].expectedAnswer,
          fontSize: 15,
          grade: {
            verdict: 'incorrect',
            question: '3/4 as a decimal',
            feedback: 'Almost! Divide 3 by 4 carefully.',
            correction: '0.75',
            checkedBy: 'answerKey',
            checkedAt: now,
          },
        },
        {
          id: 'box-m3',
          pageIndex: 0,
          x: 0.58,
          y: 0.54,
          w: 0.24,
          h: 0.054,
          text: '',
          expectedAnswer: MATH_SAMPLE_QUESTIONS[2].expectedAnswer,
          fontSize: 15,
        },
        {
          id: 'box-m4',
          pageIndex: 0,
          x: 0.58,
          y: 0.69,
          w: 0.24,
          h: 0.054,
          text: '',
          expectedAnswer: MATH_SAMPLE_QUESTIONS[3].expectedAnswer,
          fontSize: 15,
        },
      ],
      strokes: [],
    },
    {
      id: 'sample-science',
      name: 'Science_Notes.docx',
      kind: 'sample',
      sampleId: 'science',
      size: 98_420,
      createdAt: now + 1,
      pageCount: 1,
      currentPage: 1,
      zoom: 1,
      pageTexts: {
        0: SCIENCE_SAMPLE_QUESTIONS.map((q) => `${q.label} ${q.prompt}`).join('\n'),
      },
      boxes: [
        {
          id: 'box-s1',
          pageIndex: 0,
          x: 0.58,
          y: 0.255,
          w: 0.26,
          h: 0.054,
          text: '',
          expectedAnswer: SCIENCE_SAMPLE_QUESTIONS[0].expectedAnswer,
          fontSize: 15,
        },
        {
          id: 'box-s2',
          pageIndex: 0,
          x: 0.58,
          y: 0.4,
          w: 0.26,
          h: 0.054,
          text: 'Na',
          expectedAnswer: SCIENCE_SAMPLE_QUESTIONS[1].expectedAnswer,
          fontSize: 15,
        },
        {
          id: 'box-s3',
          pageIndex: 0,
          x: 0.58,
          y: 0.545,
          w: 0.26,
          h: 0.054,
          text: '',
          expectedAnswer: SCIENCE_SAMPLE_QUESTIONS[2].expectedAnswer,
          fontSize: 15,
        },
        {
          id: 'box-s4',
          pageIndex: 0,
          x: 0.58,
          y: 0.69,
          w: 0.26,
          h: 0.054,
          text: '',
          expectedAnswer: SCIENCE_SAMPLE_QUESTIONS[3].expectedAnswer,
          fontSize: 15,
        },
      ],
      strokes: [],
    },
  ];
}
