# THIẾT KẾ CƠ SỞ DỮ LIỆU & ĐẶC TẢ LƯỢC ĐỒ QUAN HỆ (DATABASE ERD SPECIFICATION — MỤC 3.1 BÁO CÁO ĐỢT 2)

> **Mục đích:** Tài liệu chuẩn hóa Lược đồ Thực thể – Liên kết (ERD) và Lược đồ Quan hệ cho toàn bộ 6 phân hệ của hệ thống quản lý trung tâm đào tạo âm nhạc.  
> **Đối tượng sử dụng:**  
> - **Nguyễn Văn Hoàng (23520355):** Dùng trực tiếp cho **Mục 3.1 (Thiết kế CSDL)** và **Mục 3.3 (Class Diagram)** trong Báo cáo Đợt 2.  
> - **Đào Phúc Đại (24520244):** Dùng để đồng bộ file `project/backend/prisma/schema.prisma`.  
> - **Khang, Huy, Quý:** Dùng làm chuẩn đặt tên trường dữ liệu trên toàn bộ 28 màn hình Figma.

---

## 1. Sơ đồ Thực thể – Liên kết Tổng thể (ERD — Mermaid `erDiagram`)

*(Nguồn sơ đồ: [`docs/diagrams/erd.mmd`](./erd.mmd))*

```mermaid
erDiagram
    StaffUser {
        string id PK
        string staffCode UK "QL-01, GVU-01, GV-01"
        string fullName
        string email UK
        string role "MANAGER | ACADEMIC_STAFF | TEACHER"
        int transitionBufferMinutes "Default: 10"
        boolean isActive
    }

    Student {
        string id PK
        string studentCode UK "HV-2026-0012"
        string fullName
        date dateOfBirth
        string learningNotes
        boolean isActive
    }

    ContactPerson {
        string id PK
        string fullName "Nguyen Van Binh"
        string phoneNumber "0909123456"
        string email
    }

    StudentContact {
        string id PK
        string studentId FK
        string contactPersonId FK
        string relationship "Phu huynh / Nguoi dai dien"
        boolean isPrimary
    }

    Subject {
        string id PK
        string code UK "PIANO, DRUM, VOCAL"
        string name
        boolean requiresIndividualInstrument "true: Piano/Drum; false: Vocal"
    }

    Program {
        string id PK
        string subjectId FK
        string code UK "PN-CB1"
        string name "Piano Co ban - Cap do 1"
        string levelName "Cap do 1"
        int defaultSessionsCount "24"
        int defaultDurationMinutes "60"
        decimal defaultGroupTuition "2400000"
        decimal defaultOneOnOneTuition "6000000"
    }

    ProgramTopic {
        string id PK
        string programId FK
        int sessionOrder "1..24"
        string topicCode "PN-CB1-T05"
        string title "Bai doc not so 1"
    }

    SkillReference {
        string id PK
        string programId FK
        string skillCode "DOC_NOT, GIU_NHIP, PHOI_HOP_2_TAY"
        string skillName
        string referencePiece "Bai doc not so 1"
        int displayOrder
        boolean isActive
    }

    Room {
        string id PK
        string roomCode UK "P-101, P-301"
        string name
        int maxHumanCapacity "5"
        int bufferMinutes "Default: 10"
        boolean isActive
    }

    RoomEquipment {
        string id PK
        string roomId FK
        string subjectId FK
        string equipmentName "Dan Piano Roland / Bo Trong / Micro"
        int totalQuantity "5"
        int goodQuantity "5"
        boolean isIndividualUnit "true: Dan/Trong; false: Micro/Loa"
    }

    CourseClass {
        string id PK
        string classCode UK "PN-CB1-K12"
        string name
        string programId FK
        string classType "GROUP | ONE_ON_ONE"
        string status "PREPARING | ENROLLING | ONGOING | COMPLETED | CANCELLED"
        int minCapacity "Snapshot: 2 or 1"
        int maxCapacity "Snapshot: 5 or 1"
        int committedSessionsCount "Snapshot: 24"
        int committedDurationMinutes "Snapshot: 60"
        decimal committedTuitionFee "Snapshot: 2400000 or 6000000"
        date startDate
    }

    ClassSession {
        string id PK
        string classId FK
        int sessionNumber "1..24"
        string topicId FK
        string roomId FK
        string assignedTeacherId FK
        datetime startTime
        datetime endTime
        string status "SCHEDULED | LOCKED | POSTPONED | REPLACED | CANCELLED"
        string replacedForSessionId FK "Null unless replacement session"
        boolean isPrivateMakeupSession "true for 1:1 or separate makeup"
    }

    WaitlistEntry {
        string id PK
        string studentId FK
        string classId FK
        datetime requestedAt
        string status "WAITING | CONTACTED | ENROLLED | SKIPPED | CLOSED"
        string skipReason
    }

    Enrollment {
        string id PK
        string enrollmentCode UK "GD-2026-0089"
        string studentId FK
        string classId FK
        string status "ACTIVE | COMPLETED | CANCELLED"
        decimal agreedTuitionFee "Snapshot: 2400000"
        int appliedMinLeaveNoticeHours "Snapshot: 24"
        int appliedMakeupExpiryDays "Snapshot: 30"
        string idempotencyKey UK
        datetime enrolledAt
    }

    Receipt {
        string id PK
        string receiptCode UK "PT-202611-0089"
        string enrollmentId FK "Nullable if PendingFund"
        string payerName "Nguyen Van Binh"
        decimal amount "2400000"
        string paymentMethod "CASH | BANK_TRANSFER"
        string bankReference UK "VCB-20261102-998877"
        string idempotencyKey UK
        string createdByStaffId FK
        datetime issuedAt
    }

    PendingFund {
        string id PK
        string receiptId FK
        string studentId FK
        decimal originalAmount
        decimal remainingBalance
        string reason "Lớp vừa hết chỗ / Chuyển khoản thừa"
        string status "PENDING | ALLOCATED | REFUNDED"
        string approvedByManagerId FK
    }

    Attendance {
        string id PK
        string sessionId FK
        string studentId FK
        string enrollmentId FK
        string makeupBookingId FK "Nullable if regular session"
        string status "PRESENT | ABSENT"
        string note
        string lockedByTeacherId FK
        datetime lockedAt
    }

    SkillAssessment {
        string id PK
        string studentId FK
        string enrollmentId FK "Always links to root enrollment"
        string actualSessionId FK "Regular or Makeup session"
        string skillReferenceId FK
        string practiceSegment "Bai doc not so 1"
        string level "NOT_ASSESSED | PRACTICING | ACHIEVED"
        string comment
        string assessedByTeacherId FK
        boolean isEffective "false if attendance changed Present->Absent"
        datetime assessedAt
    }

    LeaveRequest {
        string id PK
        string enrollmentId FK
        string originalSessionId FK
        string reason
        string contactChannel "Zalo / Dien thoai / Truc tiep"
        datetime reportedAt "Thoi diem phu huynh thuc bao"
        datetime recordedAt "Thoi diem Giao vu nhap may"
        string recordedByStaffId FK
    }

    MakeupRight {
        string id PK
        string enrollmentId FK
        string originalSessionId FK
        string leaveRequestId FK
        datetime expiresAt "originalSession.endTime + 30 days"
        string status "PENDING_SLOT | SCHEDULED | USED | NO_SHOW | EXPIRED | REVOKED"
        string revocationOrExtensionReason
    }

    MakeupBooking {
        string id PK
        string makeupRightId FK
        string targetSessionId FK
        string status "CONFIRMED | RELEASED | ATTENDED | NO_SHOW | CENTER_POSTPONED"
        string confirmedByStaffId FK
        datetime confirmedAt
    }

    SystemParameter {
        string id PK
        string paramKey UK "MAX_CAPACITY, MIN_CAPACITY, LEAVE_NOTICE_HOURS..."
        string paramName
        string value
        string unit
        string effectMechanism "COMMITMENT_SNAPSHOT | OPERATIONAL_DATE | REMINDER_THRESHOLD"
        date effectiveFrom
        string updatedByManagerId FK
    }

    ActionTask {
        string id PK
        string taskType "CONSECUTIVE_ABSENCE | MAKEUP_EXPIRING | SCHEDULE_CHANGE_NOTIFY | PENDING_FUND"
        string studentId FK
        string referenceId
        string assignedStaffId FK
        string status "OPEN | IN_PROGRESS | RESOLVED"
        string latestContactResult
        datetime dueAt
    }

    Student ||--o{ StudentContact : "co nguoi dai dien"
    ContactPerson ||--o{ StudentContact : "dai dien cho"
    Subject ||--o{ Program : "co chuong trinh"
    Program ||--o{ ProgramTopic : "gom 24 chu de"
    Program ||--o{ SkillReference : "co ky nang tham chieu"
    Room ||--o{ RoomEquipment : "trang bi"
    Program ||--o{ CourseClass : "mo lop"
    CourseClass ||--o{ ClassSession : "sinh 24 buoi"
    Room ||--o{ ClassSession : "to chuc tai"
    StaffUser ||--o{ ClassSession : "phu trach giang day"
    Student ||--o{ WaitlistEntry : "dang ky cho"
    CourseClass ||--o{ WaitlistEntry : "co danh sach cho"
    Student ||--o{ Enrollment : "ghi danh"
    CourseClass ||--o{ Enrollment : "tiep nhan"
    Enrollment ||--o{ Receipt : "thanh toan qua"
    Receipt ||--o| PendingFund : "phat sinh tien cho"
    ClassSession ||--o{ Attendance : "ghi nhan diem danh"
    Enrollment ||--o{ Attendance : "thuoc ghi danh"
    Enrollment ||--o{ SkillAssessment : "luu tien bo khoa hoc"
    ClassSession ||--o{ SkillAssessment : "danh gia tai buoi thuc te"
    SkillReference ||--o{ SkillAssessment : "theo ky nang"
    Enrollment ||--o{ LeaveRequest : "bao nghi"
    ClassSession ||--o{ LeaveRequest : "tai buoi goc"
    LeaveRequest ||--o| MakeupRight : "sinh quyen bu"
    MakeupRight ||--o{ MakeupBooking : "dat lich bu"
    ClassSession ||--o{ MakeupBooking : "nhan hoc vien bu"
```

---

## 2. Năm Quyết định Thiết kế CSDL Đắt giá (Thuyết minh cho Mục 3.1 Báo cáo)

Khi bảo vệ trước Giảng viên, nhóm nhấn mạnh **5 điểm thiết kế CSDL** phản ánh đúng bản chất bài toán Trung tâm đào tạo âm nhạc:

1. **Cơ chế Lưu Bản chụp Cam kết (Commitment Snapshot trên `CourseClass` và `Enrollment`):**
   - Bảng `SystemParameter` lưu 12 tham số mặc định. Tuy nhiên, khi tạo lớp (`CourseClass`), hệ thống sao chép (`snapshot`) các giá trị `minCapacity`, `maxCapacity`, `committedSessionsCount (24)`, `committedDurationMinutes (60)`, `committedTuitionFee` vào bản ghi Lớp.
   - Tương tự, khi ghi danh (`Enrollment`), hệ thống lưu `agreedTuitionFee`, `appliedMinLeaveNoticeHours (24h)`, `appliedMakeupExpiryDays (30 ngày)`. Nhờ đó, khi Quản lý thay đổi tham số mặc định cho khóa mới, **toàn bộ các lớp và học viên cũ vẫn được bảo toàn cam kết ban đầu**.
2. **Mô hình hóa Sức chứa Nhạc cụ Cá nhân vs. Thiết bị Dùng chung (`Subject.requiresIndividualInstrument` & `RoomEquipment.isIndividualUnit`):**
   - Với bộ môn Piano, Trống (`requiresIndividualInstrument = true`), hàm tính sức chứa buổi học lấy $\min(\text{CourseClass.maxCapacity}, \text{Room.maxHumanCapacity}, \text{RoomEquipment.goodQuantity})$.
   - Với Thanh nhạc (`requiresIndividualInstrument = false`), hệ thống xét `Room.maxHumanCapacity` và trạng thái hoạt động của hệ thống âm thanh/micro mà **không** quy đổi 1 micro thành 1 học viên.
3. **Bảo vệ Giao dịch Thu phí & Chống thu trùng (`idempotencyKey` & `bankReference`):**
   - Bảng `Enrollment` và `Receipt` đều có cột `idempotencyKey (UNIQUE)` và `Receipt.bankReference (UNIQUE)`.
   - Nếu khoản tiền đã nhận từ khách nhưng lớp vừa hết chỗ ở tích tắc cuối, `Receipt` vẫn được ghi nhận để làm bằng chứng tiền thực nhận và liên kết sang `PendingFund` (Tiền chờ xử lý), đảm bảo không bao giờ mất dấu dòng tiền.
4. **Thiết kế Hồ sơ Tiến bộ Âm nhạc Bất biến theo Lịch sử (`SkillAssessment`):**
   - Mỗi bản ghi `SkillAssessment` luôn gắn đồng thời với `enrollmentId` (ghi danh gốc) và `actualSessionId` (buổi thực tế học, kể cả buổi học bù ở lớp khác).
   - Khi xem kết quả hiện tại của một kỹ năng trong khóa học, truy vấn lấy bản ghi có `isEffective = true` của buổi học đã chốt có `ClassSession.startTime` gần nhất (không lấy theo `assessedAt`), đảm bảo việc nhập muộn hay sửa đánh giá cũ không làm sai lệch tiến độ thực tế.
5. **Tách biệt Quyền học bù (`MakeupRight`) và Lịch đặt học bù (`MakeupBooking`):**
   - Ràng buộc `UNIQUE(enrollmentId, originalSessionId)` trên `MakeupRight` đảm bảo 1 học viên vắng 1 buổi gốc chỉ sinh tối đa 1 quyền bù.
   - Một `MakeupRight` có thể trải qua nhiều lần đổi lịch hoặc trung tâm hoãn buổi bù (`MakeupBooking` cũ chuyển sang `RELEASED` hoặc `CENTER_POSTPONED`, tạo `MakeupBooking` mới) nhưng vẫn dùng chung chính quyền bù đó và giữ nguyên hạn `expiresAt` ban đầu.
