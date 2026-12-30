import type { CandidateProfile, RecruitmentNotice } from '../types.ts';

export interface MatchEvaluation {
  status: 'match' | 'caution' | 'mismatch';
  label: string;
  reasons: string[];
  passes: string[];
}

const EDU_RANK: Record<CandidateProfile['education'], number> = {
  大专: 0,
  本科: 1,
  硕士研究生: 2,
  博士研究生: 3,
};

const REQ_EDU_RANK: Record<RecruitmentNotice['education'], number> = {
  大专及以上: 0,
  本科及以上: 1,
  硕士及以上: 2,
  博士: 3,
};

export function evaluateMatch(
  notice: RecruitmentNotice,
  profile: CandidateProfile,
): MatchEvaluation {
  const reasons: string[] = [];
  const passes: string[] = [];

  // 1. 学历
  if (EDU_RANK[profile.education] < REQ_EDU_RANK[notice.education]) {
    reasons.push(`学历门槛为${notice.education}（当前为${profile.education}）`);
  } else {
    passes.push(`学历符合（要求${notice.education}）`);
  }

  // 2. 政治面貌
  if (notice.party === '中共党员(正式)') {
    if (profile.party === '中共正式党员') {
      passes.push('正式党员身份符合');
    } else {
      reasons.push(`岗位明确要求${notice.party}（当前为${profile.party}）`);
    }
  } else if (notice.party === '中共党员(含预备)') {
    if (profile.party === '中共正式党员' || profile.party === '中共预备党员') {
      passes.push('党员身份符合');
    } else {
      reasons.push(`要求中共党员(含预备)（当前为${profile.party}）`);
    }
  } else if (notice.party === '共青团员或党员') {
    if (profile.party === '群众') {
      reasons.push('要求共青团员或党员身份');
    } else {
      passes.push('政治面貌符合');
    }
  } else {
    passes.push('政治面貌不限');
  }

  // 3. 年龄
  if (profile.age > notice.ageLimit) {
    reasons.push(`年龄限制 ${notice.ageLimit} 周岁以下（当前设置 ${profile.age} 岁）`);
  } else {
    passes.push(`年龄在 ${notice.ageLimit} 周岁内`);
  }

  // 4. 学生干部经历
  let cautionLeader = false;
  if (notice.studentLeaderRequired) {
    if (profile.hasStudentLeaderExp) {
      passes.push('具备主要学生干部经历');
    } else {
      cautionLeader = true;
      reasons.push('需提供主要学生干部经历证明（如您未勾选，请核对是否满足等效工作经历）');
    }
  } else {
    passes.push('不强制学生干部经历');
  }

  // 5. 性别岗位分配提示（仅当公告显式指定分性别名额且不限名额为0时）
  const hasGenderSplit =
    notice.maleCount !== undefined || notice.femaleCount !== undefined;
  if (hasGenderSplit) {
    if (profile.gender === '男' && notice.maleCount === 0 && !notice.unlimitedGenderCount) {
      reasons.push('本次公告暂无明确面向男生的宿舍值班岗名额');
    } else if (profile.gender === '女' && notice.femaleCount === 0 && !notice.unlimitedGenderCount) {
      reasons.push('本次公告暂无明确面向女生的宿舍值班岗名额');
    }
  }

  if (reasons.length === 0) {
    return { status: 'match', label: '条件匹配', reasons: [], passes };
  }

  const hardFail = reasons.some(
    (r) =>
      r.includes('学历门槛') ||
      r.includes('政治面貌') ||
      r.includes('中共党员') ||
      r.includes('年龄限制') ||
      r.includes('名额'),
  );

  if (!hardFail && cautionLeader) {
    return { status: 'caution', label: '需核对干部经历', reasons, passes };
  }

  return { status: 'mismatch', label: '部分硬性条件不符', reasons, passes };
}
