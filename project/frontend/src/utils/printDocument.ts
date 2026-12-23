import { formatDateTimeVi, formatDateVi, formatVnd } from '../components/UiPrimitives';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function openPrintDocument({
  title,
  subtitle,
  bodyHtml,
}: {
  title: string;
  subtitle: string;
  bodyHtml: string;
}): boolean {
  const win = window.open('', '_blank', 'width=920,height=1040');
  if (!win) return false;

  const printedAt = formatDateTimeVi(new Date());
  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} · Harmony</title>
  <style>
    @page { size: A4 portrait; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Georgia, serif;
      color: #18181b;
      background: #ffffff;
      margin: 0;
      padding: 20px;
      line-height: 1.48;
      font-size: 13pt;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #27272a;
      padding-bottom: 12px;
      margin-bottom: 18px;
      gap: 16px;
    }
    .brand { font-size: 14pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; }
    .brand-sub { font-size: 10.5pt; color: #52525b; margin-top: 2px; }
    .meta-right { text-align: right; font-size: 10.5pt; color: #52525b; }
    h1 { font-size: 17pt; margin: 0 0 4px; text-align: center; text-transform: uppercase; }
    .doc-subtitle { text-align: center; font-size: 11pt; color: #52525b; margin: 0 0 18px; }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 18px;
      padding: 12px 14px;
      border: 1px solid #d4d4d8;
      border-radius: 6px;
      margin-bottom: 18px;
      background: #fafafa;
      font-size: 11.5pt;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11pt; }
    th, td { border: 1px solid #a1a1aa; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #f4f4f5; font-weight: 700; }
    .amount-box {
      margin-top: 14px;
      padding: 12px 14px;
      border: 1.5px solid #27272a;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13pt;
      font-weight: 700;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 34px;
      text-align: center;
      font-size: 11.5pt;
    }
    .sig-space { height: 64px; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border: 1px solid #a1a1aa;
      border-radius: 4px;
      font-size: 10pt;
      font-weight: 700;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div>
      <div class="brand">Trung tâm Đào tạo Âm nhạc Harmony</div>
      <div class="brand-sub">Hệ thống Quản lý Học vụ &amp; Tiến bộ Âm nhạc</div>
    </div>
    <div class="meta-right">
      <div>Ngày xuất bản: ${escapeHtml(printedAt)}</div>
      <div>Khổ chuẩn A4 dọc</div>
    </div>
  </header>
  <h1>${escapeHtml(title)}</h1>
  <p class="doc-subtitle">${escapeHtml(subtitle)}</p>
  ${bodyHtml}
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 180);
    });
  </script>
</body>
</html>`);
  win.document.close();
  return true;
}

export function printReceiptDocument(receipt: Record<string, unknown>): boolean {
  const methodText =
    receipt.paymentMethod === 'BANK_TRANSFER'
      ? `Chuyển khoản ngân hàng${receipt.bankReference ? ` (Mã GD: ${String(receipt.bankReference)})` : ''}`
      : 'Tiền mặt tại quầy';

  const bodyHtml = `
    <div class="info-grid">
      <div><strong>Số phiếu thu:</strong> ${escapeHtml(receipt.receiptCode)}</div>
      <div><strong>Ngày lập phiếu:</strong> ${escapeHtml(formatDateTimeVi(String(receipt.issuedAt)))}</div>
      <div><strong>Người nộp tiền:</strong> ${escapeHtml(receipt.payerName)}</div>
      <div><strong>Hình thức thu:</strong> ${escapeHtml(methodText)}</div>
      <div><strong>Học viên:</strong> ${escapeHtml(
        receipt.studentName
          ? `${String(receipt.studentName)}${receipt.studentCode ? ` (${String(receipt.studentCode)})` : ''}`
          : 'Chờ gắn ghi danh',
      )}</div>
      <div><strong>Mã ghi danh:</strong> ${escapeHtml(receipt.enrollmentCode ?? 'Khoản tiền chờ xử lý')}</div>
      <div><strong>Lớp học:</strong> ${escapeHtml(
        receipt.classCode ? `${String(receipt.classCode)} · ${String(receipt.className ?? '')}` : 'Chưa gắn lớp',
      )}</div>
      <div><strong>Nhân viên thu:</strong> ${escapeHtml(receipt.staffName ?? 'Giáo vụ trung tâm')}</div>
    </div>
    <div class="amount-box">
      <span>Tổng số tiền thực thu trọn khóa:</span>
      <span>${escapeHtml(formatVnd(Number(receipt.amount ?? 0)))}</span>
    </div>
    <div class="signatures">
      <div>
        <strong>Người nộp tiền</strong>
        <div class="sig-space"></div>
        <div>(${escapeHtml(receipt.payerName)})</div>
      </div>
      <div>
        <strong>Đại diện Trung tâm / Người lập phiếu</strong>
        <div class="sig-space"></div>
        <div>(${escapeHtml(receipt.staffName ?? 'Giáo vụ')})</div>
      </div>
    </div>
  `;

  return openPrintDocument({
    title: 'Phiếu thu học phí điện tử',
    subtitle: `Chứng từ thu trọn khóa · Mã phiếu ${String(receipt.receiptCode ?? '')}`,
    bodyHtml,
  });
}

const LEVEL_TEXT: Record<string, string> = {
  NOT_ASSESSED: 'Chưa đánh giá',
  PRACTICING: 'Đang luyện',
  ACHIEVED: 'Đạt',
};

const ENROLLMENT_STATUS_TEXT: Record<string, string> = {
  ACTIVE: 'Đang học',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function printProgressDocument(
  enrollment: Record<string, unknown>,
  summary: Array<Record<string, unknown>>,
): boolean {
  const rowsHtml = summary
    .map((item) => {
      const history = (item.history as Array<Record<string, unknown>>) ?? [];
      const historyLines = history
        .slice(0, 4)
        .map(
          (h) =>
            `• ${escapeHtml(formatDateVi(String(h.actualSessionStartTime)))} (${escapeHtml(
              h.actualClassCode,
            )} · Buổi ${escapeHtml(h.sessionNumber)}): ${escapeHtml(LEVEL_TEXT[String(h.level)] ?? h.level)} — ${escapeHtml(
              h.comment ?? '',
            )}`,
        )
        .join('<br/>');

      return `
        <tr>
          <td><strong>${escapeHtml(item.skillName)}</strong></td>
          <td><span class="badge">${escapeHtml(LEVEL_TEXT[String(item.currentLevel)] ?? item.currentLevel)}</span></td>
          <td>${escapeHtml(item.currentPracticeSegment)}</td>
          <td>
            <div>${escapeHtml(item.latestComment ?? 'Chưa có ghi nhận.')}</div>
            ${historyLines ? `<div style="margin-top:6px;font-size:9.5pt;color:#52525b;">${historyLines}</div>` : ''}
          </td>
        </tr>
      `;
    })
    .join('');

  const bodyHtml = `
    <div class="info-grid">
      <div><strong>Học viên:</strong> ${escapeHtml(enrollment.studentName)} (${escapeHtml(enrollment.studentCode)})</div>
      <div><strong>Mã ghi danh:</strong> ${escapeHtml(enrollment.enrollmentCode)}</div>
      <div><strong>Chương trình:</strong> ${escapeHtml(enrollment.programName)}</div>
      <div><strong>Lớp học:</strong> ${escapeHtml(enrollment.classCode)} · ${escapeHtml(enrollment.className)}</div>
      <div><strong>Bộ môn:</strong> ${escapeHtml(enrollment.subjectName)}</div>
      <div><strong>Trạng thái ghi danh:</strong> ${escapeHtml(ENROLLMENT_STATUS_TEXT[String(enrollment.status)] ?? enrollment.status)}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:22%;">Kỹ năng tham chiếu</th>
          <th style="width:15%;">Mức hiện tại</th>
          <th style="width:21%;">Bài / Đoạn luyện</th>
          <th>Nhận xét &amp; Lịch sử buổi học đã chốt</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <div class="signatures">
      <div>
        <strong>Giáo vụ xác nhận</strong>
        <div class="sig-space"></div>
        <div>(Ký và ghi rõ họ tên)</div>
      </div>
      <div>
        <strong>Phụ huynh / Học viên</strong>
        <div class="sig-space"></div>
        <div>(${escapeHtml(enrollment.studentName)})</div>
      </div>
    </div>
  `;

  return openPrintDocument({
    title: 'Hồ sơ tiến bộ âm nhạc theo khóa',
    subtitle: `Tổng hợp kỹ năng đã chốt theo ngày buổi học thực tế · ${String(enrollment.enrollmentCode ?? '')}`,
    bodyHtml,
  });
}
