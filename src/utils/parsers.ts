import type {
  EducationLevel,
  EmploymentType,
  ExamTrack,
  FujianCity,
  PartyRequirement,
  Question,
  QuestionCategory,
  QuestionType,
  RecruitmentNotice,
  SchoolTier,
} from '../types.ts';
import { getTodayStr } from './dateUtils.ts';

const SCHOOL_CITY_MAP: Array<{ keyword: string; school: string; city: FujianCity; tier: SchoolTier }> = [
  { keyword: '厦门大学', school: '厦门大学', city: '厦门', tier: '双一流/部属' },
  { keyword: '福州大学', school: '福州大学', city: '福州', tier: '双一流/部属' },
  { keyword: '华侨大学', school: '华侨大学', city: '泉州', tier: '双一流/部属' },
  { keyword: '福建师范大学', school: '福建师范大学', city: '福州', tier: '省属本科' },
  { keyword: '福建农林大学', school: '福建农林大学', city: '福州', tier: '省属本科' },
  { keyword: '集美大学', school: '集美大学', city: '厦门', tier: '省属本科' },
  { keyword: '福建医科大学', school: '福建医科大学', city: '福州', tier: '省属本科' },
  { keyword: '福建中医药大学', school: '福建中医药大学', city: '福州', tier: '省属本科' },
  { keyword: '福建理工大学', school: '福建理工大学', city: '福州', tier: '省属本科' },
  { keyword: '闽南师范大学', school: '闽南师范大学', city: '漳州', tier: '省属本科' },
  { keyword: '厦门理工学院', school: '厦门理工学院', city: '厦门', tier: '省属本科' },
  { keyword: '闽江学院', school: '闽江学院', city: '福州', tier: '省属本科' },
  { keyword: '泉州师范学院', school: '泉州师范学院', city: '泉州', tier: '省属本科' },
  { keyword: '福建江夏学院', school: '福建江夏学院', city: '福州', tier: '省属本科' },
  { keyword: '福建商学院', school: '福建商学院', city: '福州', tier: '省属本科' },
  { keyword: '福建警察学院', school: '福建警察学院', city: '福州', tier: '省属本科' },
  { keyword: '福建技术师范学院', school: '福建技术师范学院', city: '福州', tier: '省属本科' },
  { keyword: '莆田学院', school: '莆田学院', city: '莆田', tier: '省属本科' },
  { keyword: '三明学院', school: '三明学院', city: '三明', tier: '省属本科' },
  { keyword: '龙岩学院', school: '龙岩学院', city: '龙岩', tier: '省属本科' },
  { keyword: '武夷学院', school: '武夷学院', city: '南平', tier: '省属本科' },
  { keyword: '宁德师范学院', school: '宁德师范学院', city: '宁德', tier: '省属本科' },
  { keyword: '福建船政交通职业学院', school: '福建船政交通职业学院', city: '福州', tier: '公办高职' },
  { keyword: '福州职业技术大学', school: '福州职业技术大学', city: '福州', tier: '公办高职' },
  { keyword: '黎明职业大学', school: '黎明职业大学', city: '泉州', tier: '公办高职' },
  { keyword: '厦门海洋职业技术学院', school: '厦门海洋职业技术学院', city: '厦门', tier: '公办高职' },
];

const CITIES: FujianCity[] = ['福州', '厦门', '泉州', '漳州', '莆田', '三明', '南平', '龙岩', '宁德'];

function normalizeDateToken(raw: string): string | null {
  const m = raw.match(/(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/);
  if (!m) return null;
  const [, y, mo, d] = m;
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

export function parseNoticeText(rawText: string): Partial<RecruitmentNotice> {
  const text = rawText.trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] || '';

  // Infer ExamTrack
  let examTrack: ExamTrack = '高校辅导员';
  if (/考试录用公务员|省考|行政职业能力测验|申论|参公管理/.test(text) && !/辅导员/.test(text)) {
    examTrack = '福建省考';
  } else if (/事业单位公开招聘|事业单位工作人员|综合基础知识/.test(text) && !/辅导员/.test(text)) {
    examTrack = '福建事业编';
  }

  let school = '';
  let city: FujianCity = examTrack === '高校辅导员' ? '福州' : '省直/全省';
  let tier: SchoolTier =
    examTrack === '福建省考'
      ? '省直/市直机关'
      : examTrack === '福建事业编'
        ? '省属事业单位'
        : '省属本科';

  for (const item of SCHOOL_CITY_MAP) {
    if (text.includes(item.keyword)) {
      school = item.school;
      city = item.city;
      tier = item.tier;
      break;
    }
  }

  if (!school) {
    const unitMatch = text.match(/([\u4e00-\u9fa5]{2,16}(?:大学|学院|职业技术学院|职业大学|人社局|人力资源和社会保障局|人力资源和社会保障厅|公务员局|直机关))/);
    if (unitMatch) {
      school = unitMatch[1].replace(/^(?:根据|按照|依据|关于|由|经|现将)/, '');
    }
    for (const c of CITIES) {
      if (text.includes(c)) {
        city = c;
        break;
      }
    }
    if (examTrack === '高校辅导员') {
      if (/职业|高职|专科/.test(school || text)) tier = '公办高职';
      else if (/民办|独立学院|诚毅|至诚|协和|金山/.test(school || text)) tier = '民办本科';
    } else if (examTrack === '福建省考') {
      tier = /县乡|乡镇|执法|公安/.test(text) ? '县乡基层/执法' : '省直/市直机关';
    } else if (examTrack === '福建事业编') {
      tier = city === '省直/全省' ? '省属事业单位' : '地市事业单位';
    }
  }

  let employmentType: EmploymentType =
    examTrack === '福建省考' ? '公务员(行政编制)' : '事业编制';
  if (/参照公务员法管理|参公/.test(text)) employmentType = '参公管理编制';
  else if (/行政编制|公务员/.test(text) && examTrack === '福建省考') employmentType = '公务员(行政编制)';
  else if (/控制总量|备案制/.test(text)) employmentType = '控制总量/备案制';
  else if (/人事代理|劳务派遣|合同制|非在编/.test(text)) employmentType = '人事代理/合同制';

  let education: EducationLevel = examTrack === '高校辅导员' ? '硕士及以上' : '本科及以上';
  if (/博士研究生|博士学位|仅限博士/.test(text) && !/硕士/.test(text)) education = '博士';
  else if (/硕士研究生及以上|硕士及以上/.test(text)) education = '硕士及以上';
  else if (/大专及以上|专科及以上/.test(text)) education = '大专及以上';
  else if (/本科及以上/.test(text)) education = '本科及以上';

  let party: PartyRequirement = examTrack === '高校辅导员' ? '中共党员(含预备)' : '不限';
  if (/正式党员|中共正式党员/.test(text)) party = '中共党员(正式)';
  else if (/中共党员/.test(text) && !/优先/.test(text)) party = '中共党员(含预备)';
  else if (/共青团员/.test(text) && !/仅限中共党员/.test(text)) party = '共青团员或党员';
  else if (/党员优先/.test(text)) party = '不限(党员优先)';
  else if (/不限政治面貌/.test(text)) party = '不限';

  const ageMatch = text.match(/(\d{2})\s*周?岁以下|不超过\s*(\d{2})\s*周?岁/);
  const ageLimit = ageMatch ? Number(ageMatch[1] || ageMatch[2]) : examTrack === '高校辅导员' ? 30 : 35;

  const headcountMatch = text.match(/(?:招聘|拟招|招收|计划招聘|招录)[^\n]{0,20}?(?<!\d)(\d{1,4})\s*[名人个]/);
  const headcount = headcountMatch ? Number(headcountMatch[1]) : 6;

  const studentLeaderRequired = /主要学生干部|学生干部经历|班长|团支书|党支部书记/.test(text);

  const dateMatches = [...text.matchAll(/\d{4}\s*[年\-/.]\s*\d{1,2}\s*[月\-/.]\s*\d{1,2}日?/g)]
    .map((m) => normalizeDateToken(m[0]))
    .filter((d): d is string => Boolean(d));

  const today = getTodayStr();
  const applyStart = dateMatches[0] || today;
  const applyEnd = dateMatches[1] || applyStart;
  const writtenExamDate = dateMatches[2];

  const urlMatch = text.match(/https?:\/\/[^\s)）"'>]+/);

  const writtenSubjects: string[] = [];
  if (/行政职业能力测验|行测/.test(text)) writtenSubjects.push('行政职业能力测验');
  if (/申论/.test(text)) writtenSubjects.push('申论');
  if (/综合基础知识|公共基础知识|公基/.test(text)) writtenSubjects.push('综合/公共基础知识');
  if (/辅导员|思政|思想政治|43号令/.test(text)) writtenSubjects.push('高校思政与辅导员实务');
  if (/公文|材料写作/.test(text)) writtenSubjects.push('公文与材料写作');
  if (/公安专业科目/.test(text)) writtenSubjects.push('公安专业科目');
  if (writtenSubjects.length === 0) {
    writtenSubjects.push(
      examTrack === '福建省考'
        ? '行政职业能力测验、申论'
        : examTrack === '福建事业编'
          ? '综合基础知识'
          : '综合知识与辅导员岗位实务',
    );
  }

  const interviewFormats: string[] = [];
  if (/结构化/.test(text)) interviewFormats.push('结构化面试');
  if (/案例分析/.test(text)) interviewFormats.push('案例分析');
  if (/谈心谈话/.test(text)) interviewFormats.push('谈心谈话');
  if (/无领导/.test(text)) interviewFormats.push('无领导小组讨论');
  if (/试讲|宣讲/.test(text)) interviewFormats.push('主题宣讲/试讲');
  if (interviewFormats.length === 0) {
    interviewFormats.push(examTrack === '高校辅导员' ? '结构化面试' : '结构化面试');
    if (examTrack === '高校辅导员') interviewFormats.push('案例分析');
  }

  const ratioMatch = text.match(/(1\s*[:：]\s*\d)/);
  const interviewRatio = ratioMatch ? ratioMatch[1].replace('：', ':').replace(/\s+/g, '') : '1:3';

  return {
    examTrack,
    school:
      school ||
      (examTrack === '福建省考'
        ? '福建省公务员招录单位'
        : examTrack === '福建事业编'
          ? '福建省事业单位招聘单位'
          : '未识别高校（请补充）'),
    title:
      firstLine.length >= 6 && firstLine.length <= 50
        ? firstLine
        : `${school || '福建'}${examTrack}招考公告`,
    city,
    tier,
    employmentType,
    headcount,
    education,
    party,
    ageLimit,
    studentLeaderRequired,
    studentLeaderDetail: studentLeaderRequired
      ? '须具有高校期间主要学生干部经历（以原公告具体认定为准）'
      : '以原公告岗位表备注为准',
    majorRequirement: /不限专业/.test(text) ? '不限专业' : '详见公告职位/岗位表',
    applyStart,
    applyEnd,
    writtenExamDate,
    writtenSubjects,
    interviewFormats,
    interviewRatio,
    sourceUrl:
      urlMatch?.[0] ||
      (examTrack === '福建省考' ? 'https://gwykl.fujian.gov.cn/' : 'https://www.fj99.org.cn/'),
    highlights: [examTrack, city, employmentType, education],
    summary: text.slice(0, 220) + (text.length > 220 ? '…' : ''),
    isDemo: false,
  };
}

export interface BatchParseResult {
  questions: Question[];
  errors: string[];
}

const VALID_CATEGORIES: QuestionCategory[] = [
  '43号令与辅导员实务',
  '高校思政与教育法规',
  '省考行测与申论',
  '事业编综合与条例',
  '党史党建与时政',
  '公基与职业能力',
  '案例与简答自测',
];

function normalizeCategory(input?: string): QuestionCategory {
  if (!input) return '43号令与辅导员实务';
  const matched = VALID_CATEGORIES.find((c) => input.includes(c) || c.includes(input));
  if (matched) return matched;
  if (/省考|行测|申论|公务员/.test(input)) return '省考行测与申论';
  if (/事业编|事业单位|条例|综合基础/.test(input)) return '事业编综合与条例';
  if (/43|实务|心理|资助/.test(input)) return '43号令与辅导员实务';
  if (/41|法规|思政|教育/.test(input)) return '高校思政与教育法规';
  if (/党|时政|政治/.test(input)) return '党史党建与时政';
  if (/案例|简答|谈心|面试/.test(input)) return '案例与简答自测';
  return '公基与职业能力';
}

function inferExamTrackByCategory(category: QuestionCategory): Question['examTrack'] {
  if (category === '省考行测与申论') return '福建省考';
  if (category === '事业编综合与条例') return '福建事业编';
  if (category === '党史党建与时政' || category === '公基与职业能力') return '通用公共';
  return '高校辅导员';
}

export function parseQuestionsBatch(
  rawInput: string,
  defaultCategory: QuestionCategory = '43号令与辅导员实务',
): BatchParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { questions: [], errors: ['输入内容为空'] };
  }

  // 1. JSON array
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const questions: Question[] = [];
      const errors: string[] = [];
      arr.forEach((item, idx) => {
        if (!item || typeof item.stem !== 'string' || !item.stem.trim() || !item.answer) {
          errors.push(`第 ${idx + 1} 条 JSON 缺少 stem 或 answer`);
          return;
        }
        const category = normalizeCategory(item.category || defaultCategory);
        const type: QuestionType = ['single', 'multi', 'judge', 'case'].includes(item.type)
          ? item.type
          : Array.isArray(item.options) && item.options.length > 0
            ? String(item.answer).length > 1
              ? 'multi'
              : 'single'
            : ['对', '错', '正确', '错误'].includes(String(item.answer).trim())
              ? 'judge'
              : 'case';
        questions.push({
          id: item.id || `imp-${Date.now()}-${idx}`,
          examTrack: item.examTrack || inferExamTrackByCategory(category),
          category,
          type,
          stem: item.stem.trim(),
          options: Array.isArray(item.options) ? item.options.map(String) : undefined,
          answer: String(item.answer).trim().toUpperCase().replace('正确', '对').replace('错误', '错'),
          analysis: String(item.analysis || '暂无解析').trim(),
          reference: item.reference ? String(item.reference) : undefined,
          difficulty: ['基础', '高频', '拔高'].includes(item.difficulty) ? item.difficulty : '高频',
          sourceTag: item.sourceTag || '批量导入',
        });
      });
      return { questions, errors };
    } catch {
      return { questions: [], errors: ['JSON 格式解析失败，请检查引号和括号是否闭合'] };
    }
  }

  // 2. Plain text blocks
  const blocks = trimmed
    .split(/\n\s*---+\s*\n|\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: Question[] = [];
  const errors: string[] = [];

  blocks.forEach((block, idx) => {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const stemLines: string[] = [];
    const options: string[] = [];
    let answer = '';
    let analysis = '';
    let category = defaultCategory;

    for (const line of lines) {
      const catMatch = line.match(/^(?:\d+[.、．)]\s*)?(?:分类|科目)[:：]\s*(.+)$/);
      if (catMatch) {
        category = normalizeCategory(catMatch[1]);
        continue;
      }
      const ansMatch = line.match(/^(?:答案|参考答案|正确答案)[:：]\s*(.+)$/);
      if (ansMatch) {
        answer = ansMatch[1].trim();
        continue;
      }
      const anaMatch = line.match(/^(?:解析|答案解析)[:：]\s*(.+)$/);
      if (anaMatch) {
        analysis = anaMatch[1].trim();
        continue;
      }
      const optMatch = line.match(/^[A-F][.、．\s]\s*(.+)$/);
      if (optMatch) {
        options.push(optMatch[1].trim());
        continue;
      }
      if (!answer && options.length === 0) {
        stemLines.push(line.replace(/^\d+[.、．)]\s*/, ''));
      } else if (analysis) {
        analysis += ` ${line}`;
      }
    }

    const stem = stemLines.join(' ').trim();
    if (!stem) {
      errors.push(`第 ${idx + 1} 块未识别出题干`);
      return;
    }
    if (!answer) {
      errors.push(`第 ${idx + 1} 题（${stem.slice(0, 14)}…）缺少“答案：”行`);
      return;
    }

    const cleanAns = answer
      .replace(/正确|√|T/gi, '对')
      .replace(/错误|×|F/gi, '错');

    let type: QuestionType = 'single';
    if (options.length > 0) {
      const letters = cleanAns.toUpperCase().replace(/[^A-F]/g, '');
      type = letters.length > 1 ? 'multi' : 'single';
      answer = letters || cleanAns;
    } else if (cleanAns === '对' || cleanAns === '错') {
      type = 'judge';
      answer = cleanAns;
    } else {
      type = 'case';
      answer = cleanAns;
    }

    questions.push({
      id: `txt-${Date.now()}-${idx}`,
      examTrack: inferExamTrackByCategory(category),
      category,
      type,
      stem,
      options: options.length > 0 ? options : undefined,
      answer,
      analysis: analysis || '导入题目（可在题库中补充解析）。',
      difficulty: '高频',
      sourceTag: '批量导入',
    });
  });

  return { questions, errors };
}
