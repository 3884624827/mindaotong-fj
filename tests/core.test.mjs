import test from 'node:test';
import assert from 'node:assert/strict';

import { SEED_NOTICES } from '../src/data/seedNotices.ts';
import { SEED_QUESTIONS } from '../src/data/seedQuestions.ts';
import { SEED_SOURCES } from '../src/data/seedSources.ts';
import { evaluateMatch } from '../src/utils/matcher.ts';
import {
  buildCalendarEvents,
  generateIcsContent,
  getCountdownLabel,
  getMonthGrid,
} from '../src/utils/dateUtils.ts';
import { parseNoticeText, parseQuestionsBatch } from '../src/utils/parsers.ts';
import { detectAntiBotChallenge, extractAnnouncementLinks } from '../server/parsers.mjs';
import { createDefaultPatrolState, processPatrolResults } from '../server/patrol.mjs';

test('seed data covers all Fujian universities, 9 cities, 福建省考, and 福建事业编 cleanly', () => {
  const counselorNotices = SEED_NOTICES.filter((n) => n.examTrack === '高校辅导员');
  const civilNotices = SEED_NOTICES.filter((n) => n.examTrack === '福建省考');
  const publicNotices = SEED_NOTICES.filter((n) => n.examTrack === '福建事业编');
  const rollingRealNotices = SEED_NOTICES.filter((n) => n.isRolling && !n.isDemo);

  assert.ok(counselorNotices.length >= 85, `expected >=85 Fujian colleges, got ${counselorNotices.length}`);
  assert.ok(civilNotices.length >= 4);
  assert.ok(publicNotices.length >= 4);
  assert.ok(rollingRealNotices.length >= 30, `expected >=30 real/rolling channels, got ${rollingRealNotices.length}`);

  const schools = new Set(counselorNotices.map((n) => n.school));
  for (const requiredSchool of [
    '厦门大学',
    '福州大学',
    '福建师范大学',
    '福建福耀科技大学',
    '福州理工学院',
    '泉州职业技术大学',
    '厦门医学院',
    '厦门大学嘉庚学院',
    '三明学院',
    '龙岩学院',
    '武夷学院',
    '宁德师范学院',
    '漳州职业技术学院',
    '福建水利电力职业技术学院',
    '闽西职业技术学院',
    '宁德职业技术学院',
  ]) {
    assert.ok(schools.has(requiredSchool), `missing university notice for ${requiredSchool}`);
  }

  const civilQuestions = SEED_QUESTIONS.filter((q) => q.examTrack === '福建省考');
  const publicQuestions = SEED_QUESTIONS.filter((q) => q.examTrack === '福建事业编');
  assert.ok(civilQuestions.length >= 8);
  assert.ok(publicQuestions.length >= 8);

  const sourceTracks = new Set(SEED_SOURCES.map((s) => s.examTrack));
  assert.ok(sourceTracks.has('高校辅导员'));
  assert.ok(sourceTracks.has('福建省考'));
  assert.ok(sourceTracks.has('福建事业编'));
  assert.ok(SEED_SOURCES.length >= 100, `expected >=100 sources, got ${SEED_SOURCES.length}`);

  const sourceCities = new Set(SEED_SOURCES.map((s) => s.city));
  for (const city of ['福州', '厦门', '泉州', '漳州', '莆田', '三明', '南平', '龙岩', '宁德']) {
    assert.ok(sourceCities.has(city), `sources should cover ${city}`);
  }

  for (const q of SEED_QUESTIONS) {
    assert.ok(q.id && q.examTrack && q.stem && q.answer && q.analysis, `question ${q.id} complete`);
  }

  const fzfu = SEED_NOTICES.find((n) => n.id === 'fzfu-2027-jan');
  assert.ok(fzfu && fzfu.applyEnd === '2027-01-05' && !fzfu.isRolling && fzfu.dormDutyRequired);
});

test('candidate matcher handles 辅导员, 省考, and 事业编 thresholds accurately', () => {
  const fjnu = SEED_NOTICES.find((n) => n.id === 'fjnu-2027-spring');
  const gwy = SEED_NOTICES.find((n) => n.id === 'fj-gwy-prov-2027');
  const fzSy = SEED_NOTICES.find((n) => n.id === 'fj-sy-fz-2027');
  assert.ok(fjnu && gwy && fzSy);

  const nonPartyUndergrad = {
    education: '本科',
    party: '群众',
    age: 28,
    hasStudentLeaderExp: false,
    gender: '男',
    preferredCities: ['福州'],
  };

  assert.equal(evaluateMatch(fjnu, nonPartyUndergrad).status, 'mismatch');
  assert.equal(evaluateMatch(gwy, nonPartyUndergrad).status, 'match');
  assert.equal(evaluateMatch(fzSy, nonPartyUndergrad).status, 'match');

  const juniorCollege = { ...nonPartyUndergrad, education: '大专' };
  assert.equal(evaluateMatch(gwy, juniorCollege).status, 'mismatch');
  assert.equal(evaluateMatch(fzSy, juniorCollege).status, 'match');
});

test('smart notice text parser extracts 辅导员, 省考, and 事业编 tracks accurately', () => {
  const counselorRaw = `福建医科大学2027年春季公开招聘专职辅导员方案
福建医科大学因工作需要，公开招聘事业编制专职辅导员8名。
须为中共党员（含预备党员），硕士研究生及以上学历，年龄30周岁以下，具有主要学生干部经历。
报名时间：2027年01月05日至2027年01月18日，拟定笔试时间为2027年01月29日。
详情见 https://www.fjmu.edu.cn/`;
  const p1 = parseNoticeText(counselorRaw);
  assert.equal(p1.examTrack, '高校辅导员');
  assert.equal(p1.school, '福建医科大学');
  assert.equal(p1.headcount, 8);

  const gwyRaw = `福建省2027年度考试录用公务员补充公告
根据福建省公务员局统一部署，福州市机关计划招录行政编制公务员45名，本科及以上学历，年龄35周岁以下。
报名时间：2027年01月08日至2027年01月14日，笔试时间为2027年03月15日，笔试科目为行政职业能力测验和申论。
https://gwykl.fujian.gov.cn/`;
  const p2 = parseNoticeText(gwyRaw);
  assert.equal(p2.examTrack, '福建省考');
  assert.equal(p2.school, '福建省公务员局');
  assert.equal(p2.employmentType, '公务员(行政编制)');
  assert.equal(p2.headcount, 45);
  assert.equal(p2.city, '福州');

  const syRaw = `福州市人社局2027年上半年事业单位公开招聘工作人员方案
福州市属及区县事业单位计划招聘事业编制工作人员120名，大专及以上学历，年龄35周岁以下，考综合基础知识。`;
  const p3 = parseNoticeText(syRaw);
  assert.equal(p3.examTrack, '福建事业编');
  assert.equal(p3.education, '大专及以上');
  assert.equal(p3.headcount, 120);
});

test('batch question parser supports structured text with 省考/事业编 categories and JSON arrays', () => {
  const textInput = `1. 分类：事业编综合与条例
《事业单位人事管理条例》规定初次就业3年以上聘用合同试用期为多久？
A. 3个月
B. 6个月
C. 12个月
D. 24个月
答案：C
解析：第十三条规定为12个月。

2. 分类：省考行测与申论
福建省考公安执法勤务岗位需要加试公安专业科目。
答案：对
解析：依据省考招录方案。`;

  const res = parseQuestionsBatch(textInput);
  assert.equal(res.errors.length, 0);
  assert.equal(res.questions.length, 2);
  assert.equal(res.questions[0].examTrack, '福建事业编');
  assert.equal(res.questions[1].examTrack, '福建省考');
  assert.equal(res.questions[1].type, 'judge');
});

test('date countdown, calendar grid, and ICS export include examTrack labels', () => {
  const fjnu = SEED_NOTICES.find((n) => n.id === 'fjnu-2027-spring');
  const gwy = SEED_NOTICES.find((n) => n.id === 'fj-gwy-prov-2027');
  assert.ok(fjnu && gwy);
  const cd = getCountdownLabel(fjnu, '2027-01-05');
  assert.equal(cd.phase, '报名中');
  assert.equal(cd.urgent, true);

  const grid = getMonthGrid(2026, 11);
  assert.equal(grid.length, 42);

  const events = buildCalendarEvents([fjnu, gwy], [
    { id: 'r1', date: '2027-01-03', title: '开具党员证明', note: '找党支部盖章' },
  ]);
  const ics = generateIcsContent(events);
  assert.ok(ics.includes('[高校辅导员] 福建师范大学 · 报名截止'));
  assert.ok(ics.includes('[福建省考]'));

  const rollingNotice = SEED_NOTICES.find((n) => n.isRolling);
  assert.ok(rollingNotice);
  const rCd = getCountdownLabel(rollingNotice, '2027-12-31');
  assert.equal(rCd.phase, '报名中');
  assert.equal(rCd.label, '常年/滚动投递');
  assert.equal(buildCalendarEvents([rollingNotice], []).length, 0);
});

test('server HTML link extractor and patrol deduplication engine work properly', () => {
  const html = `
    <html><head><title>高校人才网福建专栏</title></head>
    <body>
      <li><a href="/zhaopin/guangdong/fudaoyuan/">广东高校辅导员招聘</a></li>
      <li><a href="/job/990.html">福州大学至诚学院学生宿舍火灾探测报警器采购项目结果公告</a></li>
      <li><a href="/job/991.html">广州某学院2027年专职辅导员招聘公告</a><span>2026-12-28</span></li>
      <li><a href="/job/992.html">2026-12-21 福州外语外贸学院2027年专职辅导员招聘公告</a><span>2026-12-21</span></li>
      <li><a href="https://rsc.fjnu.edu.cn/about">机构简介</a></li>
    </body></html>
  `;
  const extracted = extractAnnouncementLinks(html, 'https://www.gaoxiaojob.com/', undefined, {
    mustMatchFujian: true,
  });
  assert.equal(extracted.links.length, 1);
  assert.equal(extracted.links[0].title, '福州外语外贸学院2027年专职辅导员招聘公告');
  assert.equal(extracted.links[0].publishedDate, '2026-12-21');
  assert.equal(detectAntiBotChallenge(403, 'Forbidden'), true);
  assert.ok(SEED_SOURCES.filter((s) => s.isCoreHub).length >= 7);

  const baseStore = {
    notices: [{ id: 'n1', sourceUrl: 'https://existing.fj.gov.cn/old.htm' }],
    patrol: createDefaultPatrolState(1000),
  };

  const sourceResults = [
    {
      sourceId: 'src-fjgwy',
      sourceName: '福建省公务员考试录用网',
      examTrack: '福建省考',
      city: '省直/全省',
      status: 'ok',
      links: [
        {
          title: '福建省2027年度考试录用公务员公告',
          url: 'https://gwykl.fujian.gov.cn/notice-2027.htm',
          matchedKeywords: ['公务员', '考试录用', '公告'],
        },
        {
          title: '已存在公告',
          url: 'https://existing.fj.gov.cn/old.htm',
          matchedKeywords: ['公告'],
        },
      ],
    },
    {
      sourceId: 'src-fj99-sy',
      sourceName: '福建就业网',
      examTrack: '福建事业编',
      city: '省直/全省',
      status: 'blocked',
      links: [],
      message: '受限',
    },
  ];

  const updated = processPatrolResults({
    store: baseStore,
    sourceResults,
    trigger: 'auto',
    durationMs: 250,
    nowMs: 2000,
  });

  assert.equal(updated.patrol.inbox.length, 1);
  assert.equal(updated.patrol.inbox[0].examTrack, '福建省考');
  assert.equal(updated.patrol.inbox[0].status, 'pending');
  assert.equal(updated.patrol.logs.length, 1);
  assert.equal(updated.patrol.logs[0].checkedCount, 2);
  assert.equal(updated.patrol.logs[0].newFoundCount, 1);
  assert.equal(updated.patrol.logs[0].blockedCount, 1);
  assert.ok(updated.patrol.config.nextRunAt !== null);

  // Re-running with same link should deduplicate and produce 0 new inbox items
  const second = processPatrolResults({
    store: updated,
    sourceResults,
    trigger: 'manual',
    durationMs: 120,
    nowMs: 3000,
  });
  assert.equal(second.patrol.inbox.length, 1);
  assert.equal(second.patrol.logs[0].newFoundCount, 0);
});
