import type { RoleName } from '../../auth/auth.helpers';

export type CopilotRole = RoleName | 'GUEST';
export type CopilotMode = 'gemini' | 'local';
export type CopilotTone = 'brand' | 'mint' | 'peach' | 'cream' | 'coral';

export interface CopilotToolTraceStep {
  tool: string;
  label: string;
  detail: string;
  status: 'ok' | 'blocked';
}

export type CopilotCard =
  | {
      type: 'class_capacity';
      id: string;
      code: string;
      title: string;
      subtitle: string;
      deliveryMode?: 'ONSITE' | 'ONLINE';
      statusLabel: string;
      tone: CopilotTone;
      occupiedSeats: number;
      maxCapacity: number;
      metrics: Array<{ label: string; value: string }>;
      explanation: string;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'makeup_option';
      id: string;
      studentName: string;
      originalLabel: string;
      candidateLabel: string;
      scheduleText: string;
      roomOrMode: string;
      criteriaPassed: number;
      criteriaTotal: number;
      isEligible: boolean;
      summary: string;
      failedReasons: string[];
      tone: CopilotTone;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'schedule_item';
      id: string;
      title: string;
      subtitle: string;
      timeText: string;
      location: string;
      teacherName: string;
      deliveryMode: 'ONSITE' | 'ONLINE';
      badgeLabel: string;
      tone: CopilotTone;
      onlineUrl?: string | null;
      onlineLinkStatus?: 'AVAILABLE' | 'LOCKED' | 'NOT_ONLINE';
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'progress_snapshot';
      id: string;
      studentName: string;
      classLabel: string;
      achievedCount: number;
      practicingCount: number;
      notAssessedCount: number;
      skills: Array<{
        skillName: string;
        level: 'NOT_ASSESSED' | 'PRACTICING' | 'ACHIEVED';
        levelLabel: string;
      }>;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'queue_summary';
      id: string;
      title: string;
      value: string;
      subtitle: string;
      tone: CopilotTone;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'rbac_notice';
      title: string;
      message: string;
      allowedRoleHint: string;
      actionLabel?: string;
      actionPath?: string;
    };

export interface CopilotSuggestionChip {
  id: string;
  label: string;
  prompt: string;
}

export interface CopilotSuggestionsResponse {
  role: CopilotRole;
  roleLabel: string;
  greeting: string;
  summaryLine: string;
  modeAvailable: CopilotMode;
  suggestions: CopilotSuggestionChip[];
}

export interface CopilotChatResponse {
  reply: string;
  mode: CopilotMode;
  role: CopilotRole;
  roleLabel: string;
  generatedAt: string;
  toolTrace: CopilotToolTraceStep[];
  cards: CopilotCard[];
  followUps: string[];
  groundedNote: string;
}

export interface ToolExecutionResult {
  replyLines: string[];
  cards: CopilotCard[];
  toolTrace: CopilotToolTraceStep[];
  followUps: string[];
  rawContext: Record<string, unknown>;
}
