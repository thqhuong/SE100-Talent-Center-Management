import { Inject, Injectable } from '@nestjs/common';
import type { Actor } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';
import { CopilotToolsService, normalizeTextVi, roleLabelVi } from './copilot-tools.service';
import type {
  CopilotChatResponse,
  CopilotMode,
  CopilotRole,
  CopilotSuggestionChip,
  CopilotSuggestionsResponse,
  ToolExecutionResult,
} from './copilot.types';

@Injectable()
export class CopilotService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(CopilotToolsService) private readonly tools: CopilotToolsService,
  ) {}

  private hasGeminiKey(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  async getSuggestions(actor: Actor | null, currentRoute = ''): Promise<CopilotSuggestionsResponse> {
    const role: CopilotRole = actor?.role ?? 'GUEST';
    const modeAvailable: CopilotMode = this.hasGeminiKey() ? 'gemini' : 'local';

    if (role === 'GUEST') {
      const enrollingCount = await this.db.courseClass.count({ where: { status: 'ENROLLING' } });
      return {
        role,
        roleLabel: roleLabelVi(role),
        greeting: 'Xin chào! Mình là trợ lý tư vấn Harmony.',
        summaryLine: `Hiện có ${enrollingCount} lớp đang mở ghi danh (tại trung tâm & online).`,
        modeAvailable,
        suggestions: [
          { id: 'pub-piano', label: 'Các lớp Piano đang mở', prompt: 'Các lớp Piano đang mở ghi danh và học phí?' },
          { id: 'pub-online', label: 'Lớp học online hiện có', prompt: 'Trung tâm đang mở lớp học online nào?' },
          { id: 'pub-all', label: 'Xem tất cả lớp đang mở', prompt: 'Tất cả lớp đang mở ghi danh và số chỗ trống?' },
        ],
      };
    }

    if (role === 'STUDENT') {
      const makeupPending = await this.db.makeupRight.count({
        where: { status: 'PENDING_SLOT', enrollment: { studentId: actor!.studentId! } },
      });
      return {
        role,
        roleLabel: roleLabelVi(role),
        greeting: `Chào ${actor!.name}!`,
        summaryLine:
          makeupPending > 0
            ? `Bạn đang có ${makeupPending} quyền học bù chờ Giáo vụ xếp lịch.`
            : 'Mình có thể xem nhanh lịch học, link Meet/Zoom và Hồ sơ tiến bộ của bạn.',
        modeAvailable,
        suggestions: [
          { id: 'stu-sched', label: 'Lịch học sắp tới của tôi', prompt: 'Lịch học sắp tới của tôi?' },
          { id: 'stu-link', label: 'Link học online buổi tới', prompt: 'Link học online buổi tới ở đâu?' },
          { id: 'stu-prog', label: 'Tiến bộ kỹ năng của tôi', prompt: 'Tiến bộ kỹ năng hiện tại của tôi?' },
          { id: 'stu-rbac', label: 'Thử kiểm tra bảo mật RBAC', prompt: 'Cho tôi xem tiền chờ toàn trung tâm' },
        ],
      };
    }

    if (role === 'TEACHER') {
      const upcoming = await this.db.classSession.count({
        where: { status: 'SCHEDULED', endTime: { gte: new Date() }, assignedTeacherId: actor!.staffId! },
      });
      return {
        role,
        roleLabel: roleLabelVi(role),
        greeting: `Chào ${actor!.name}!`,
        summaryLine: `Bạn có ${upcoming} buổi dạy sắp tới trong lịch phân công.`,
        modeAvailable,
        suggestions: [
          { id: 'tch-sched', label: 'Lịch dạy sắp tới', prompt: 'Lịch dạy sắp tới của tôi?' },
          { id: 'tch-prog', label: 'Tiến bộ học viên của tôi', prompt: 'Tiến bộ kỹ năng của học viên trong lớp tôi dạy?' },
          { id: 'tch-rooms', label: 'Tình trạng phòng đàn', prompt: 'Phòng đàn nào đang sẵn sàng?' },
        ],
      };
    }

    const [approvals, makeups, funds] = await Promise.all([
      this.db.approvalRequest.count({ where: { status: 'PENDING' } }),
      this.db.makeupRight.count({ where: { status: 'PENDING_SLOT' } }),
      this.db.pendingFund.count({ where: { status: 'PENDING' } }),
    ]);

    const suggestions: CopilotSuggestionChip[] = [
      { id: 'ops-brief', label: 'Tóm tắt hôm nay', prompt: 'Hôm nay trung tâm có gì cần xử lý?' },
      { id: 'ops-makeup', label: 'Tìm ca học bù', prompt: 'Tìm ca học bù phù hợp cho học viên đang chờ?' },
      { id: 'ops-funds', label: 'Tiền chờ xử lý', prompt: 'Tiền chờ đang treo bao nhiêu?' },
      { id: 'ops-rooms', label: 'Phòng & thiết bị đàn', prompt: 'Kiểm tra sức chứa các phòng đàn?' },
    ];

    if (/^\/app\/(classes|students|rooms)\/[a-zA-Z0-9-]+$/.test(currentRoute)) {
      suggestions.unshift({
        id: 'ops-page',
        label: 'Tóm tắt trang này',
        prompt: 'Tóm tắt nhanh thông tin trang tôi đang mở',
      });
    }

    return {
      role,
      roleLabel: roleLabelVi(role),
      greeting: `Chào ${actor!.name}!`,
      summaryLine: `${approvals} yêu cầu chờ duyệt · ${makeups} quyền học bù · ${funds} khoản tiền chờ.`,
      modeAvailable,
      suggestions: suggestions.slice(0, 4),
    };
  }

  async chat(
    actor: Actor | null,
    input: { message: string; currentRoute?: string },
  ): Promise<CopilotChatResponse> {
    const role: CopilotRole = actor?.role ?? 'GUEST';
    const message = input.message.trim();
    const norm = normalizeTextVi(message);
    const currentRoute = typeof input.currentRoute === 'string' ? input.currentRoute : '';

    const result = await this.dispatchTools(actor, role, norm, message, currentRoute);
    const fallbackReply = result.replyLines.join('\n');

    let finalReply = fallbackReply;
    let mode: CopilotMode = 'local';

    const wasBlocked = result.toolTrace.some((t) => t.status === 'blocked');
    if (!wasBlocked && this.hasGeminiKey()) {
      const llmReply = await this.synthesizeWithGemini(role, message, result);
      if (llmReply) {
        finalReply = llmReply;
        mode = 'gemini';
      }
    }

    return {
      reply: finalReply,
      mode,
      role,
      roleLabel: roleLabelVi(role),
      generatedAt: new Date().toISOString(),
      toolTrace: result.toolTrace,
      cards: result.cards,
      followUps: result.followUps,
      groundedNote: wasBlocked
        ? `Bảo vệ phân quyền RBAC phía máy chủ · Vai trò: ${roleLabelVi(role)}`
        : `Dữ liệu trực tiếp từ PostgreSQL · Vai trò: ${roleLabelVi(role)}`,
    };
  }

  private async dispatchTools(
    actor: Actor | null,
    role: CopilotRole,
    norm: string,
    rawMessage: string,
    currentRoute: string,
  ): Promise<ToolExecutionResult> {
    const asksPendingFundOrRevenue =
      /tien cho|doanh thu|quy trung tam|hoc phi trung tam|tong thu|so du|audit|nhat ky he thong|phe duyet/.test(norm);
    const asksRooms = /phong dan|phong hoc|dan tot|thiet bi|nhac cu|bao tri|p-?\d{3}/.test(norm);
    const asksMakeup = /hoc bu|ca bu|bu rieng|tro ly hoc bu|quyen hoc bu|quyen bu|bao nghi/.test(norm);
    const asksProgress = /tien bo|ky nang|danh gia|dat|dang luyen|ho so hoc tap/.test(norm);
    const asksScheduleOrLink = /lich hoc|lich day|buoi toi|buoi hoc|link|meet|zoom|truc tuyen|vao lop/.test(norm);
    const asksBriefing = /hom nay|tong quan|can xu ly|can duyet|cong viec|hang doi|tom tat van hanh/.test(norm);
    const asksOwnBilling = /bien nhan|phieu thu|hoc phi cua toi|hoa don cua toi/.test(norm);
    const asksThisPage = /trang nay|lop nay|hoc vien nay|phong nay|dang mo/.test(norm);
    const asksCatalogue = /lop nao|mo ghi danh|dang mo|hoc phi|khoa hoc|piano|guitar|thanh nhac|trong|violin|online/.test(norm);

    if (asksThisPage && currentRoute) {
      const ctx = await this.tools.inspectRouteContext(actor, currentRoute);
      if (ctx) return ctx;
    }

    // Strict RBAC Pre-Guard for unauthorized sensitive queries before invoking any LLM or internal tool
    if (role === 'GUEST' && (asksPendingFundOrRevenue || asksRooms || asksMakeup || asksBriefing || asksProgress)) {
      return this.tools.buildRbacRefusal(
        role,
        'Yêu cầu cần đăng nhập đúng vai trò',
        'Dữ liệu nội bộ trung tâm (tiền chờ, phòng đàn, học bù, tiến bộ, hàng đợi duyệt) không hiển thị công khai. Bạn có thể hỏi về các lớp đang mở và học phí tham khảo.',
        'Tài khoản đã đăng nhập (theo từng vai trò)',
      );
    }

    if (role === 'STUDENT' && asksRooms) {
      return this.tools.inspectRoomsAndCapacity(actor, rawMessage);
    }
    if (role === 'STUDENT' && asksPendingFundOrRevenue && !asksOwnBilling) {
      return this.tools.buildRbacRefusal(
        role,
        'Không có quyền xem tài chính & điều hành trung tâm',
        'Tài khoản Học viên không được phép truy cập sổ tiền chờ, doanh thu, phê duyệt hoặc nhật ký hệ thống của trung tâm.',
        'Quản lý · Giáo vụ',
      );
    }

    if (asksMakeup) return this.tools.queryMakeupOptions(actor, rawMessage);
    if (asksProgress) return this.tools.getStudentProgress(actor, rawMessage);
    if (asksOwnBilling && role === 'STUDENT') return this.tools.getPendingFundsAndBilling(actor);
    if (asksPendingFundOrRevenue) return this.tools.getPendingFundsAndBilling(actor);
    if (asksBriefing) return this.tools.getOperationalBriefing(actor);
    if (asksRooms) return this.tools.inspectRoomsAndCapacity(actor, rawMessage);
    if (asksScheduleOrLink && actor) return this.tools.getScheduleAndOnlineLinks(actor, rawMessage);
    if (asksCatalogue || role === 'GUEST') return this.tools.getPublicCatalogue(actor, rawMessage);

    if (role === 'MANAGER' || role === 'ACADEMIC_STAFF') return this.tools.getOperationalBriefing(actor);
    if (role === 'TEACHER' || role === 'STUDENT') return this.tools.getScheduleAndOnlineLinks(actor, rawMessage);
    return this.tools.getPublicCatalogue(actor, rawMessage);
  }

  private async synthesizeWithGemini(
    role: CopilotRole,
    userMessage: string,
    toolResult: ToolExecutionResult,
  ): Promise<string | null> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return null;
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const prompt = [
      'Bạn là Harmony Copilot — trợ lý điều phối của phần mềm quản lý trung tâm âm nhạc Harmony.',
      `Vai trò người dùng hiện tại: ${roleLabelVi(role)}.`,
      'Quy tắc bắt buộc:',
      '1. Chỉ sử dụng số liệu có trong JSON ngữ cảnh bên dưới, tuyệt đối không bịa thêm lớp, tiền, ngày giờ hoặc quyền truy cập.',
      '2. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, chuyên nghiệp (tối đa 4 câu hoặc 3 gạch đầu dòng ngắn).',
      '3. Không hiển thị JSON thô; thẻ tương tác chi tiết đã được giao diện hiển thị ngay bên dưới.',
      `Câu hỏi: ${userMessage}`,
      `Dữ liệu CSDL đã lọc theo quyền: ${JSON.stringify(toolResult.rawContext).slice(0, 6000)}`,
    ].join('\n');

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 512 },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('')
        .trim();
      return text || null;
    } catch {
      return null;
    }
  }
}
