const { PrismaClient } = require('@prisma/client');
const { encodePassword } = require('./password.cjs');

const db = new PrismaClient();
const fixture = 'harmony-full-v2';

function vnTime(dayOffset, hour, minute = 0) {
  const vnNow = new Date(Date.now() + 7 * 3600_000);
  return new Date(
    Date.UTC(
      vnNow.getUTCFullYear(),
      vnNow.getUTCMonth(),
      vnNow.getUTCDate() + dayOffset,
      hour - 7,
      minute,
      0,
      0,
    ),
  );
}

async function seed() {
  if (process.env.DEMO_SEED !== 'true' || process.env.NODE_ENV === 'production') {
    throw new Error('Demo initialization requires DEMO_SEED=true in a development environment.');
  }

  const password = 'HarmonyDemo2026!';
  const sharedHash = await encodePassword(password);

  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(62100601)`;
      if (await tx.seedRun.findUnique({ where: { name: fixture } })) return;
      if (
        (await tx.account.count()) ||
        (await tx.courseClass.count()) ||
        (await tx.student.count()) ||
        (await tx.staffUser.count())
      ) {
        throw new Error('Refusing to add demo accounts to a populated database.');
      }

      // 1. Staff & Accounts (preserving exact demo emails for check-starter.mjs)
      const staffDefs = [
        { id: 'demo-staff-manager', email: 'manager@harmony.test', code: 'QL-01', name: 'Trần Quốc Bảo', phone: '0901 234 501', role: 'MANAGER' },
        { id: 'demo-staff-staff', email: 'staff@harmony.test', code: 'GVU-01', name: 'Lê Thu Hà', phone: '0901 234 502', role: 'ACADEMIC_STAFF' },
        { id: 'demo-staff-teacher', email: 'teacher@harmony.test', code: 'GV-01', name: 'Nguyễn Hoàng Nam', phone: '0901 234 503', role: 'TEACHER' },
        { id: 'demo-staff-mai', email: 'teacher.mai@harmony.test', code: 'GV-02', name: 'Phạm Mai Anh', phone: '0901 234 504', role: 'TEACHER' },
        { id: 'demo-staff-minh', email: 'teacher.minh@harmony.test', code: 'GV-03', name: 'Trần Đức Minh', phone: '0901 234 505', role: 'TEACHER' },
        { id: 'demo-staff-thao', email: 'teacher.thao@harmony.test', code: 'GV-04', name: 'Lê Thanh Thảo', phone: '0901 234 506', role: 'TEACHER' },
        { id: 'demo-staff-hung', email: 'teacher.hung@harmony.test', code: 'GV-05', name: 'Đỗ Quốc Hưng', phone: '0901 234 507', role: 'TEACHER' },
        { id: 'demo-staff-linh', email: 'staff.linh@harmony.test', code: 'GVU-02', name: 'Nguyễn Ngọc Linh', phone: '0901 234 508', role: 'ACADEMIC_STAFF' },
      ];
      for (const s of staffDefs) {
        await tx.account.create({
          data: {
            email: s.email,
            passwordHash: sharedHash,
            staff: {
              create: {
                id: s.id,
                staffCode: s.code,
                fullName: s.name,
                phoneNumber: s.phone,
                role: s.role,
              },
            },
          },
        });
      }

      // 2. Subjects
      const subjects = {};
      for (const [code, name, requiresIndividualInstrument] of [
        ['PIANO', 'Piano', true],
        ['VOCAL', 'Thanh nhạc', false],
        ['GUITAR', 'Guitar', true],
        ['VIOLIN', 'Violin', true],
        ['DRUMS', 'Trống', true],
      ]) {
        subjects[code] = await tx.subject.create({
          data: { code, name, requiresIndividualInstrument },
        });
      }

      // Teacher Qualifications
      const qualPairs = [
        ['demo-staff-teacher', 'PIANO', 'Cơ bản'],
        ['demo-staff-teacher', 'VOCAL', 'Cơ bản'],
        ['demo-staff-mai', 'PIANO', 'Cơ bản'],
        ['demo-staff-mai', 'PIANO', 'Trung cấp'],
        ['demo-staff-mai', 'VIOLIN', 'Cơ bản'],
        ['demo-staff-minh', 'GUITAR', 'Cơ bản'],
        ['demo-staff-minh', 'DRUMS', 'Cơ bản'],
        ['demo-staff-thao', 'VOCAL', 'Cơ bản'],
        ['demo-staff-thao', 'PIANO', 'Cơ bản'],
        ['demo-staff-thao', 'PIANO', 'Trung cấp'],
        ['demo-staff-hung', 'DRUMS', 'Cơ bản'],
        ['demo-staff-hung', 'GUITAR', 'Cơ bản'],
      ];
      for (const [teacherId, subCode, levelName] of qualPairs) {
        await tx.teacherQualification.create({
          data: { teacherId, subjectId: subjects[subCode].id, levelName },
        });
      }

      // 3. Rooms & Equipment (6 rooms)
      const rooms = {};
      const roomDefs = [
        ['P-101', 'Phòng Piano 01', 5, 'READY', null, 'PIANO', 'Đàn piano điện Yamaha P-125', 5, 5, true],
        ['P-102', 'Phòng Piano 02', 5, 'READY', '1 đàn phụ đang chờ thay dây pedal', 'PIANO', 'Đàn piano điện Roland FP-30X', 5, 4, true],
        ['P-103', 'Phòng Kèm 1:1', 2, 'READY', null, 'PIANO', 'Đàn piano cơ Upright U1', 2, 2, true],
        ['P-201', 'Phòng Guitar & Trống', 5, 'READY', null, 'GUITAR', 'Guitar classic & acoustic chuẩn', 5, 5, true],
        ['P-301', 'Studio Thanh nhạc', 5, 'READY', null, 'VOCAL', 'Hệ thống âm thanh & micro phòng thu', 2, 2, false],
        ['P-106', 'Phòng Piano 06', 5, 'MAINTENANCE', 'Kiểm tra pedal và phím số 36', 'PIANO', 'Đàn piano điện Korg B2', 5, 3, true],
        ['P-202', 'Phòng Violin & Hòa tấu', 4, 'READY', null, 'VIOLIN', 'Đàn Violin 4/4 chuẩn phòng tập', 4, 4, true],
        ['P-302', 'Phòng Piano 03 · Kèm 1:1 & Thu âm', 3, 'READY', null, 'PIANO', 'Đàn Piano cơ Kawai K-300', 3, 3, true],
      ];
      for (const [code, name, maxHumanCapacity, maintenanceStatus, maintenanceNote, subCode, eqName, totalQty, goodQty, isInd] of roomDefs) {
        const room = await tx.room.create({
          data: { roomCode: code, name, maxHumanCapacity, maintenanceStatus, maintenanceNote },
        });
        rooms[code] = room;
        await tx.roomEquipment.create({
          data: {
            roomId: room.id,
            subjectId: subjects[subCode].id,
            equipmentName: eqName,
            totalQuantity: totalQty,
            goodQuantity: goodQty,
            isIndividualUnit: isInd,
          },
        });
      }
      await tx.roomEquipment.create({
        data: {
          roomId: rooms['P-201'].id,
          subjectId: subjects['DRUMS'].id,
          equipmentName: 'Bộ trống điện Roland TD-17',
          totalQuantity: 3,
          goodQuantity: 3,
          isIndividualUnit: true,
        },
      });
      await tx.roomEquipment.create({
        data: {
          roomId: rooms['P-103'].id,
          subjectId: subjects['VIOLIN'].id,
          equipmentName: 'Đàn Violin 4/4 chuẩn phòng tập',
          totalQuantity: 2,
          goodQuantity: 2,
          isIndividualUnit: true,
        },
      });
      await tx.roomEquipment.create({
        data: {
          roomId: rooms['P-302'].id,
          subjectId: subjects['VOCAL'].id,
          equipmentName: 'Hệ thống âm thanh phòng thu K-300',
          totalQuantity: 2,
          goodQuantity: 2,
          isIndividualUnit: false,
        },
      });

      // 4. Programs, Topics & Skills
      const programDefs = [
        {
          key: 'PIANO-CB1',
          subject: 'PIANO',
          name: 'Piano cơ bản',
          levelName: 'Cơ bản',
          deliveryModes: ['ONSITE', 'ONLINE'],
          objective: 'Gọi tên nốt nhạc, giữ nhịp 4/4 và phối hợp hai tay trên tác phẩm cơ bản.',
          groupFee: 2400000,
          oneFee: 6000000,
          topics: [
            ['PN-CB1-T01', 'Tư thế ngồi, vị trí nốt Đô và nhịp phách cơ bản', 'Đặt đúng dáng ngón cong tự nhiên, nhận biết quãng Đô-Son.', 'Bài luyện 5 ngón tay phải & trái (Hanón bài 1)'],
            ['PN-CB1-T02', 'Hợp âm cơ bản và chuyển ngón tay phải', 'Chuyển mượt thế ngón từ Đô lên Fa và giữ đều phách 4/4.', 'Etude nhịp 4/4 số 2 · C Major Scale'],
            ['PN-CB1-T03', 'Phối hợp hai tay trên giai điệu 8 ô nhịp', 'Tay trái đệm nốt trắng giữ nhịp, tay phải đi giai điệu rõ nét.', 'Menuet đơn giản · Bài luyện phối hợp #3'],
            ['PN-CB1-T04', 'Dấu lặng đen, nốt móc đơn và sắc thái mf/mp', 'Kiểm soát độ nặng ngón tay để phân biệt rõ sắc thái.', 'Luyện tiết tấu móc đơn trên C-G'],
            ['PN-CB1-T05', 'Hợp âm rải Arpeggio và nối câu nhạc', 'Giữ cổ tay mềm dẻo khi rải hợp âm Đô trưởng – Sol trưởng.', 'Tiểu phẩm mùa thu (phiên bản cơ bản)'],
            ['PN-CB1-T06', 'Tổng ôn cuối giai đoạn và biểu diễn ngắn', 'Hoàn thành tiểu phẩm 16 ô nhịp đúng tốc độ metronome 76 BPM.', 'Tiểu phẩm tổng hợp Piano Cơ bản'],
          ],
          skills: [
            ['PN-SK1', 'Đọc nốt hai khóa Sol & Fa', 'Bài đọc thị tấu số 1'],
            ['PN-SK2', 'Giữ nhịp phách ổn định (4/4)', 'Metronome 72–80 BPM'],
            ['PN-SK3', 'Phối hợp hai tay độc lập', 'Tiểu phẩm C Major'],
            ['PN-SK4', 'Tư thế ngồi & kỹ thuật dáng ngón', 'Hanón bài 1 & 2'],
          ],
        },
        {
          key: 'VOCAL-CB1',
          subject: 'VOCAL',
          name: 'Thanh nhạc nền tảng',
          levelName: 'Cơ bản',
          deliveryModes: ['ONLINE', 'ONSITE'],
          objective: 'Luyện tư thế, kiểm soát hơi thở hoành và hát đúng cao độ qua lớp trực tiếp.',
          groupFee: 2400000,
          oneFee: 6000000,
          topics: [
            ['TN-CB1-T01', 'Lấy hơi bụng và điều tiết luồng hơi đều', 'Giữ vai thả lỏng, mở khoang bụng khi hít vào 4 nhịp.', 'Bài xì hơi S-Z 12 giây'],
            ['TN-CB1-T02', 'Mở khẩu hình và giữ cao độ quãng 5', 'Hát nguyên âm A-E-I-O-U tròn vành rõ chữ không gằn cổ.', 'Mẫu luyện thanh 5 nốt Đô-Son'],
            ['TN-CB1-T03', 'Chuyển giọng êm và cộng minh mặt nạ', 'Kết nối giọng ngực và giọng pha mượt mà trên quãng trung.', 'Bài luyện Ngâm M-N trên giai điệu'],
            ['TN-CB1-T04', 'Xử lý sắc thái và nhả chữ trong ca khúc', 'Đặt trọng âm lời hát đúng phách mạnh của nhịp.', 'Ca khúc thực hành giọng trung'],
          ],
          skills: [
            ['TN-SK1', 'Kiểm soát hơi thở hoành', 'Bài xì hơi 12–16 giây'],
            ['TN-SK2', 'Giữ cao độ chuẩn quãng 5', 'Mẫu luyện thanh quãng 5'],
            ['TN-SK3', 'Mở khẩu hình & nhả chữ rõ', 'Đoạn điệp khúc thực hành'],
            ['TN-SK4', 'Xử lý sắc thái & kết nối câu hát', 'Ca khúc thực hành giọng trung'],
          ],
        },
        {
          key: 'GUITAR-CB1',
          subject: 'GUITAR',
          name: 'Guitar đệm hát cơ bản',
          levelName: 'Cơ bản',
          deliveryModes: ['ONSITE'],
          objective: 'Bấm chuẩn hợp âm mở, giữ nhịp quạt chả và chuyển hợp âm mượt theo bài hát.',
          groupFee: 2400000,
          oneFee: 6000000,
          topics: [
            ['GT-CB1-T01', 'Tư thế ôm đàn, lên dây và rải 4 dây cơ bản', 'Tay phải rải đều P-I-M-A không vướng dây.', 'Bài luyện dây buông P-I-M-A'],
            ['GT-CB1-T02', 'Bộ hợp âm C – Am – Fmaj7 – G', 'Bấm sạch tiếng không rè dây khi chuyển giữa 4 hợp âm.', 'Vòng hợp âm Ballad 4/4'],
            ['GT-CB1-T03', 'Điệu Slow Rock và quạt chả cơ bản', 'Giữ cổ tay phải thả lỏng khi quạt xuống – lên.', 'Đoạn điệp khúc nhịp 6/8'],
            ['GT-CB1-T04', 'Ghép đệm và hát trọn vẹn một bài', 'Giữ tốc độ ổn định từ intro đến outro.', 'Ca khúc thực hành Guitar Cơ bản'],
          ],
          skills: [
            ['GT-SK1', 'Bấm sạch hợp âm mở', 'Vòng C – Am – F – G'],
            ['GT-SK2', 'Giữ nhịp tay phải (rải & quạt)', 'Điệu Ballad 4/4'],
            ['GT-SK3', 'Chuyển hợp âm đúng phách', 'Bài thực hành cuối khóa'],
          ],
        },
        {
          key: 'PIANO-11',
          subject: 'PIANO',
          name: 'Piano kèm 1:1 trung cấp',
          levelName: 'Trung cấp',
          deliveryModes: ['ONSITE'],
          objective: 'Phát triển kỹ thuật legato, sử dụng pedal vang và xử lý tác phẩm cổ điển/bán cổ điển.',
          groupFee: 2400000,
          oneFee: 6000000,
          topics: [
            ['PN-11-T01', 'Kỹ thuật Pedal đồng bộ và Legato', 'Đạp pedal sau khi nhấn phím để không bị nhòe hòa thanh.', 'Burgmüller Op.100 No.2'],
            ['PN-11-T02', 'Gam 2 quãng tám và hợp âm đảo', 'Chuyển ngón cái mượt mà qua hai quãng tám đều tay.', 'Gam Sol trưởng & Rê trưởng'],
            ['PN-11-T03', 'Xử lý tương phản động lực học', 'Kiểm soát độ vang câu trả lời giữa tay trái và tay phải.', 'Sonatina in C Op.36 No.1'],
            ['PN-11-T04', 'Biểu diễn hoàn chỉnh tác phẩm trung cấp', 'Giữ nhịp và sắc thái biểu cảm suốt 32 ô nhịp.', 'Tác phẩm tự chọn trung cấp'],
          ],
          skills: [
            ['PN11-SK1', 'Kỹ thuật Pedal sạch hòa thanh', 'Burgmüller Op.100'],
            ['PN11-SK2', 'Chạy gam 2 quãng tám đều tốc', 'G Major 2 Octaves'],
            ['PN11-SK3', 'Biểu cảm và kiểm soát sắc thái', 'Sonatina Op.36'],
          ],
        },
        {
          key: 'VIOLIN-CB1',
          subject: 'VIOLIN',
          name: 'Violin khởi đầu',
          levelName: 'Cơ bản',
          deliveryModes: ['ONSITE'],
          objective: 'Cầm vĩ chuẩn xác, kéo thẳng vĩ trên dây buông và bấm đúng cao độ thế tay 1.',
          groupFee: 2600000,
          oneFee: 6400000,
          topics: [
            ['VL-CB1-T01', 'Tư thế đặt đàn và kéo vĩ thẳng trên dây buông', 'Giữ vĩ song song ngựa đàn từ gót vĩ tới mũi vĩ.', 'Luyện dây buông A – D'],
            ['VL-CB1-T02', 'Đặt ngón 1-2-3 trên dây La và Rê', 'Bấm đầu ngón đúng vị trí cao độ chuẩn.', 'Suzuki Book 1 · Bài 1'],
            ['VL-CB1-T03', 'Nối vĩ Legato và tách vĩ Staccato', 'Phân biệt rõ độ nảy của cổ tay phải.', 'Bài tập tiết tấu Suzuki'],
            ['VL-CB1-T04', 'Trình diễn giai điệu ngắn thế tay 1', 'Phối hợp đều hai tay trên 16 ô nhịp.', 'Twinkle Variations'],
          ],
          skills: [
            ['VL-SK1', 'Đường vĩ thẳng và âm sắc sạch', 'Dây buông A – D – G – E'],
            ['VL-SK2', 'Cao độ chuẩn thế tay 1', 'Ngón 1-2-3 dây La'],
            ['VL-SK3', 'Kiểm soát tốc độ vĩ', 'Suzuki Book 1'],
          ],
        },
        {
          key: 'DRUMS-CB1',
          subject: 'DRUMS',
          name: 'Trống hiện đại nhập môn',
          levelName: 'Cơ bản',
          deliveryModes: ['ONSITE'],
          objective: 'Cầm dùi chuẩn, giữ nhịp rock/pop 4/4 và chuyển fill trống 1 ô nhịp gọn gàng.',
          groupFee: 2500000,
          oneFee: 6200000,
          topics: [
            ['DR-CB1-T01', 'Cầm dùi matched grip và Single Stroke Roll', 'Giữ cổ tay nảy tự nhiên trên mặt pad luyện tập.', 'Luyện Single/Double Stroke 70 BPM'],
            ['DR-CB1-T02', 'Điệu Rock 8 beat cơ bản (Hi-hat, Snare, Kick)', 'Phối hợp tay phải Hi-hat với chân Bass đúng phách 1 và 3.', 'Groove 8 beat chuẩn'],
            ['DR-CB1-T03', 'Fill trống 1 ô nhịp và quay về Crash', 'Chuyển từ Hi-hat sang Tom-tom không lệch nhịp.', 'Fill 16th note cơ bản'],
            ['DR-CB1-T04', 'Chơi theo backing track Pop/Rock', 'Giữ groove ổn định suốt 32 ô nhịp cùng nhạc nền.', 'Backing track Pop 90 BPM'],
          ],
          skills: [
            ['DR-SK1', 'Kỹ thuật cổ tay & độ đều dùi', 'Single Stroke 80 BPM'],
            ['DR-SK2', 'Phối hợp tay chân 8 beat', 'Rock Groove 4/4'],
            ['DR-SK3', 'Fill trống về nhịp đúng Crash', 'Fill 4 phách'],
          ],
        },
      ];

      const programs = {};
      const topicsByKey = {};
      const skillsByKey = {};
      for (const def of programDefs) {
        const prog = await tx.program.create({
          data: {
            code: def.key,
            name: def.name,
            levelName: def.levelName,
            subjectId: subjects[def.subject].id,
            deliveryModes: def.deliveryModes,
            objective: def.objective,
            defaultSessionsCount: 24,
            defaultDurationMinutes: 60,
            defaultGroupTuition: def.groupFee,
            defaultOneOnOneTuition: def.oneFee,
          },
        });
        programs[def.key] = prog;
        topicsByKey[def.key] = [];
        for (const [idx, [topicCode, title, objective, practiceMaterials]] of def.topics.entries()) {
          const topic = await tx.programTopic.create({
            data: {
              programId: prog.id,
              sessionOrder: idx + 1,
              topicCode,
              title,
              objective,
              practiceMaterials,
            },
          });
          topicsByKey[def.key].push(topic);
        }
        skillsByKey[def.key] = [];
        for (const [idx, [skillCode, skillName, referencePiece]] of def.skills.entries()) {
          const skill = await tx.skillReference.create({
            data: {
              programId: prog.id,
              skillCode,
              skillName,
              referencePiece,
              displayOrder: idx + 1,
            },
          });
          skillsByKey[def.key].push(skill);
        }
      }

      // 5. Students & Contacts (10 students)
      const students = {};
      const studentDefs = [
        { alias: 'an', code: 'HV-01', name: 'Nguyễn Minh An', dob: '2017-04-12', notes: 'Học Piano buổi chiều tối, ưu tiên xếp phòng P-101.', contact: 'Nguyễn Minh Tuấn', rel: 'Phụ huynh (Ba)', phone: '0903 111 201', emailAccount: 'an@harmony.test' },
        { alias: 'binh', code: 'HV-02', name: 'Trần Gia Bình', dob: '2006-09-20', notes: 'Tham gia lớp Thanh nhạc trực tuyến qua Google Meet.', contact: 'Trần Gia Bình (Tự liên hệ)', rel: 'Bản thân', phone: '0903 111 202', emailAccount: 'binh@harmony.test' },
        { alias: 'hamy', code: 'HV-03', name: 'Lê Hà My', dob: '2016-11-05', notes: 'Nắm nhịp nhanh, đang luyện thêm thị tấu khóa Fa.', contact: 'Lê Thị Lan', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 203' },
        { alias: 'giahuy', code: 'HV-04', name: 'Phạm Gia Huy', dob: '2015-02-18', notes: 'Cần nhắc chuẩn bị bài trước buổi học.', contact: 'Phạm Văn Dũng', rel: 'Phụ huynh (Ba)', phone: '0903 111 204' },
        { alias: 'baongoc', code: 'HV-05', name: 'Võ Bảo Ngọc', dob: '2004-06-15', notes: 'Học Thanh nhạc online kết hợp Piano.', contact: 'Võ Bảo Ngọc', rel: 'Bản thân', phone: '0903 111 205' },
        { alias: 'khanhvy', code: 'HV-06', name: 'Đặng Khánh Vy', dob: '2013-08-29', notes: 'Theo học đồng thời Thanh nhạc online và Guitar.', contact: 'Đặng Văn Hải', rel: 'Phụ huynh (Ba)', phone: '0903 111 206' },
        { alias: 'minhkhoi', code: 'HV-07', name: 'Hoàng Minh Khôi', dob: '2016-01-10', notes: 'Đang theo lớp Piano Cơ bản K14.', contact: 'Hoàng Thị Mai', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 207' },
        { alias: 'thaonhi', code: 'HV-08', name: 'Bùi Thảo Nhi', dob: '2017-12-03', notes: 'Học nhóm sáng cuối tuần.', contact: 'Bùi Thanh Tùng', rel: 'Phụ huynh (Ba)', phone: '0903 111 208' },
        { alias: 'quangvinh', code: 'HV-09', name: 'Ngô Quang Vinh', dob: '2009-03-25', notes: 'Yêu thích Guitar đệm hát.', contact: 'Ngô Thị Hạnh', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 209' },
        { alias: 'baotram', code: 'HV-10', name: 'Lý Bảo Trâm', dob: '2012-07-14', notes: 'Học kèm 1:1 trung cấp Piano.', contact: 'Lý Quốc Việt', rel: 'Phụ huynh (Ba)', phone: '0903 111 210' },
        { alias: 'minhthu', code: 'HV-11', name: 'Trần Minh Thư', dob: '2014-05-19', notes: 'Đã hoàn thành Piano cơ bản K11, đang học thêm Violin khởi đầu.', contact: 'Trần Quốc Dũng', rel: 'Phụ huynh (Ba)', phone: '0903 111 211', emailAccount: 'minhthu@harmony.test' },
        { alias: 'giakhang', code: 'HV-12', name: 'Lê Gia Khang', dob: '2011-08-14', notes: 'Đam mê Trống hiện đại, quan tâm học thêm Guitar cuối tuần.', contact: 'Lê Thị Hương', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 212' },
        { alias: 'thaochi', code: 'HV-13', name: 'Phạm Thảo Chi', dob: '2005-03-22', notes: 'Sinh viên học kết hợp Violin và Thanh nhạc trực tuyến.', contact: 'Phạm Thảo Chi', rel: 'Bản thân', phone: '0903 111 213', emailAccount: 'thaochi@harmony.test' },
        { alias: 'duyanh', code: 'HV-14', name: 'Nguyễn Duy Anh', dob: '2013-11-08', notes: 'Có 1 quyền học bù Trống sắp hết hạn trong 4 ngày.', contact: 'Nguyễn Văn Tùng', rel: 'Phụ huynh (Ba)', phone: '0903 111 214' },
        { alias: 'phuonglinh', code: 'HV-15', name: 'Vũ Phương Linh', dob: '2015-09-30', notes: 'Nắm cao độ nhanh, đã hoàn thành 1 buổi học bù Violin.', contact: 'Vũ Thị Ngọc', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 215' },
        { alias: 'hoangnam_hv', code: 'HV-16', name: 'Đoàn Hoàng Nam', dob: '2007-02-11', notes: 'Học Trống hiện đại K02 tối thứ 3 và thứ 6.', contact: 'Đoàn Minh Hải', rel: 'Phụ huynh (Ba)', phone: '0903 111 216' },
        { alias: 'khanhlinh', code: 'HV-17', name: 'Trương Khánh Linh', dob: '2016-06-27', notes: 'Học song song kèm 1:1 Piano online qua Zoom và Thanh nhạc K04.', contact: 'Trương Văn Sơn', rel: 'Phụ huynh (Ba)', phone: '0903 111 217' },
        { alias: 'tuananh', code: 'HV-18', name: 'Bùi Tuấn Anh', dob: '2008-12-04', notes: 'Học viên mới đăng ký tư vấn, chưa ghi danh lớp nào.', contact: 'Bùi Thị Mai', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 218' },
        { alias: 'giabao', code: 'HV-19', name: 'Đỗ Gia Bảo', dob: '2012-04-09', notes: 'Đăng ký trước cả Trống K03 và Violin K02 cuối tuần.', contact: 'Đỗ Quốc Hùng', rel: 'Phụ huynh (Ba)', phone: '0903 111 219' },
        { alias: 'ngochan', code: 'HV-20', name: 'Hồ Ngọc Hân', dob: '2014-10-16', notes: 'Thích nhạc cụ dây và nhịp điệu sôi động.', contact: 'Hồ Thị Lan', rel: 'Phụ huynh (Mẹ)', phone: '0903 111 220' },
      ];
      for (const sd of studentDefs) {
        const st = await tx.student.create({
          data: {
            studentCode: sd.code,
            fullName: sd.name,
            dateOfBirth: new Date(sd.dob),
            learningNotes: sd.notes,
          },
        });
        const cp = await tx.contactPerson.create({
          data: {
            fullName: sd.contact,
            phoneNumber: sd.phone,
            email: sd.emailAccount ?? null,
          },
        });
        await tx.studentContact.create({
          data: {
            studentId: st.id,
            contactPersonId: cp.id,
            relationship: sd.rel,
            isPrimary: true,
          },
        });
        if (sd.emailAccount) {
          await tx.account.create({
            data: {
              email: sd.emailAccount,
              passwordHash: sharedHash,
              studentId: st.id,
            },
          });
        }
        students[sd.alias] = st;
      }

      // 6. Course Classes (7 classes)
      const classes = {};
      classes['PN-CB1-K12'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-CB1-K12',
          name: 'Piano cơ bản · K12',
          programId: programs['PIANO-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ONGOING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(-7, 18, 0),
        },
      });
      classes['TN-CB1-K02'] = await tx.courseClass.create({
        data: {
          classCode: 'TN-CB1-K02',
          name: 'Thanh nhạc nền tảng · K02',
          programId: programs['VOCAL-CB1'].id,
          deliveryMode: 'ONLINE',
          classType: 'GROUP',
          status: 'ONGOING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(-6, 19, 30),
        },
      });
      classes['PN-CB1-K14'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-CB1-K14',
          name: 'Piano cơ bản · K14',
          programId: programs['PIANO-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ONGOING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(-2, 15, 30),
        },
      });
      classes['PN-CB1-K13'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-CB1-K13',
          name: 'Piano cơ bản · K13',
          programId: programs['PIANO-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ONGOING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(-4, 14, 0),
        },
      });
      classes['PN-CB1-K15'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-CB1-K15',
          name: 'Piano cơ bản · K15 (Sắp khai giảng)',
          programId: programs['PIANO-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ENROLLING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(3, 18, 0),
        },
      });
      classes['GT-CB1-K05'] = await tx.courseClass.create({
        data: {
          classCode: 'GT-CB1-K05',
          name: 'Guitar đệm hát · K05',
          programId: programs['GUITAR-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ENROLLING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(0, 16, 0),
        },
      });
      classes['PN-11-K03'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-11-K03',
          name: 'Piano kèm 1:1 · K03',
          programId: programs['PIANO-11'].id,
          deliveryMode: 'ONSITE',
          classType: 'ONE_ON_ONE',
          status: 'ONGOING',
          minCapacity: 1,
          maxCapacity: 1,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 6000000,
          startDate: vnTime(-5, 10, 0),
        },
      });
      classes['VL-CB1-K01'] = await tx.courseClass.create({
        data: {
          classCode: 'VL-CB1-K01',
          name: 'Violin khởi đầu · K01',
          programId: programs['VIOLIN-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ONGOING',
          minCapacity: 2,
          maxCapacity: 4,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2600000,
          startDate: vnTime(-6, 17, 0),
        },
      });
      classes['DR-CB1-K02'] = await tx.courseClass.create({
        data: {
          classCode: 'DR-CB1-K02',
          name: 'Trống hiện đại · K02',
          programId: programs['DRUMS-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ONGOING',
          minCapacity: 2,
          maxCapacity: 3,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2500000,
          startDate: vnTime(-5, 18, 0),
        },
      });
      classes['TN-CB1-K04'] = await tx.courseClass.create({
        data: {
          classCode: 'TN-CB1-K04',
          name: 'Thanh nhạc nền tảng · K04 (Online)',
          programId: programs['VOCAL-CB1'].id,
          deliveryMode: 'ONLINE',
          classType: 'GROUP',
          status: 'ENROLLING',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(1, 19, 30),
        },
      });
      classes['DR-CB1-K03'] = await tx.courseClass.create({
        data: {
          classCode: 'DR-CB1-K03',
          name: 'Trống hiện đại · K03 (Sắp khai giảng)',
          programId: programs['DRUMS-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ENROLLING',
          minCapacity: 2,
          maxCapacity: 3,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2500000,
          startDate: vnTime(1, 10, 0),
        },
      });
      classes['VL-CB1-K02'] = await tx.courseClass.create({
        data: {
          classCode: 'VL-CB1-K02',
          name: 'Violin khởi đầu · K02 (Cuối tuần)',
          programId: programs['VIOLIN-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ENROLLING',
          minCapacity: 2,
          maxCapacity: 4,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2600000,
          startDate: vnTime(1, 8, 30),
        },
      });
      classes['PN-11-K04'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-11-K04',
          name: 'Piano kèm 1:1 · K04 (Online Zoom)',
          programId: programs['PIANO-CB1'].id,
          deliveryMode: 'ONLINE',
          classType: 'ONE_ON_ONE',
          status: 'ONGOING',
          minCapacity: 1,
          maxCapacity: 1,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 6000000,
          startDate: vnTime(-4, 19, 0),
        },
      });
      classes['PN-CB1-K11'] = await tx.courseClass.create({
        data: {
          classCode: 'PN-CB1-K11',
          name: 'Piano cơ bản · K11 (Hoàn thành)',
          programId: programs['PIANO-CB1'].id,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'COMPLETED',
          minCapacity: 2,
          maxCapacity: 5,
          committedSessionsCount: 24,
          committedDurationMinutes: 60,
          committedTuitionFee: 2400000,
          startDate: vnTime(-14, 14, 0),
        },
      });

      // 7. Class Sessions (carefully scheduled with zero room/teacher conflicts)
      const sessions = {};
      const mkSession = async (key, data) => {
        const s = await tx.classSession.create({ data });
        sessions[key] = s;
        return s;
      };

      // K12 (An's ONSITE Piano class — GV Nam, P-101)
      await mkSession('k12-s1', {
        classId: classes['PN-CB1-K12'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-CB1'][0].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(-7, 18, 0),
        endTime: vnTime(-7, 19, 0),
        status: 'LOCKED',
      });
      await mkSession('k12-s2', {
        classId: classes['PN-CB1-K12'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-CB1'][1].id, // T02 — An missed this!
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(-3, 18, 0),
        endTime: vnTime(-3, 19, 0),
        status: 'LOCKED',
      });
      await mkSession('k12-s3', {
        id: 'demo-session-an',
        classId: classes['PN-CB1-K12'].id,
        sessionNumber: 3,
        topicId: topicsByKey['PIANO-CB1'][2].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(-1, 17, 30),
        endTime: vnTime(-1, 18, 30),
        status: 'SCHEDULED',
      });
      await mkSession('k12-s4', {
        classId: classes['PN-CB1-K12'].id,
        sessionNumber: 4,
        topicId: topicsByKey['PIANO-CB1'][3].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(2, 18, 0),
        endTime: vnTime(2, 19, 0),
        status: 'SCHEDULED',
      });
      await mkSession('k12-s5', {
        classId: classes['PN-CB1-K12'].id,
        sessionNumber: 5,
        topicId: topicsByKey['PIANO-CB1'][4].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(5, 18, 0),
        endTime: vnTime(5, 19, 0),
        status: 'SCHEDULED',
      });

      // K02 (Binh's ONLINE Vocal class — GV Nam, no room)
      await mkSession('k02-s1', {
        classId: classes['TN-CB1-K02'].id,
        sessionNumber: 1,
        topicId: topicsByKey['VOCAL-CB1'][0].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(-6, 19, 30),
        endTime: vnTime(-6, 20, 30),
        status: 'LOCKED',
        onlineMeetingUrl: 'https://meet.google.com/harmony-tn-cb1-k02',
        meetingPlatform: 'GOOGLE_MEET',
      });
      await mkSession('k02-s2', {
        id: 'demo-session-binh',
        classId: classes['TN-CB1-K02'].id,
        sessionNumber: 2,
        topicId: topicsByKey['VOCAL-CB1'][1].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(0, 19, 30),
        endTime: vnTime(0, 20, 30),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://meet.google.com/harmony-tn-cb1-k02',
        meetingPlatform: 'GOOGLE_MEET',
      });
      await mkSession('k02-s3', {
        classId: classes['TN-CB1-K02'].id,
        sessionNumber: 3,
        topicId: topicsByKey['VOCAL-CB1'][2].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(3, 19, 30),
        endTime: vnTime(3, 20, 30),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://meet.google.com/harmony-tn-cb1-k02',
        meetingPlatform: 'GOOGLE_MEET',
      });

      // K14 (Piano ONSITE — GV Mai Anh, P-102 — matching T02 on +1d 15:30 with seats available!)
      await mkSession('k14-s1', {
        classId: classes['PN-CB1-K14'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-CB1'][0].id,
        roomId: rooms['P-102'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(-2, 15, 30),
        endTime: vnTime(-2, 16, 30),
        status: 'LOCKED',
      });
      await mkSession('k14-s2-today', {
        classId: classes['PN-CB1-K14'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-CB1'][2].id,
        roomId: rooms['P-102'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(0, 15, 30),
        endTime: vnTime(0, 16, 30),
        status: 'SCHEDULED',
      });
      await mkSession('k14-s3-makeup', {
        classId: classes['PN-CB1-K14'].id,
        sessionNumber: 3,
        topicId: topicsByKey['PIANO-CB1'][1].id, // T02 — eligible makeup for An!
        roomId: rooms['P-102'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(1, 15, 30),
        endTime: vnTime(1, 16, 30),
        status: 'SCHEDULED',
      });
      await mkSession('k14-s4', {
        classId: classes['PN-CB1-K14'].id,
        sessionNumber: 4,
        topicId: topicsByKey['PIANO-CB1'][3].id,
        roomId: rooms['P-102'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(4, 15, 30),
        endTime: vnTime(4, 16, 30),
        status: 'SCHEDULED',
      });

      // K13 (Piano ONSITE — GV Mai Anh, P-102 — T02 on +2d 14:00 FULL 4/4!)
      await mkSession('k13-s1', {
        classId: classes['PN-CB1-K13'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-CB1'][0].id,
        roomId: rooms['P-102'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(-4, 14, 0),
        endTime: vnTime(-4, 15, 0),
        status: 'LOCKED',
      });
      await mkSession('k13-s2-full', {
        classId: classes['PN-CB1-K13'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-CB1'][1].id, // T02 — full 4/4 once 1 makeup booking added!
        roomId: rooms['P-102'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(2, 14, 0),
        endTime: vnTime(2, 15, 0),
        status: 'SCHEDULED',
      });

      // K15 (ENROLLING Piano — GV Nam, P-101 — 4/5 enrolled, last seat contention target!)
      await mkSession('k15-s1', {
        classId: classes['PN-CB1-K15'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-CB1'][0].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(4, 18, 0),
        endTime: vnTime(4, 19, 0),
        status: 'SCHEDULED',
      });
      await mkSession('k15-s2', {
        classId: classes['PN-CB1-K15'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-CB1'][1].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(7, 18, 0),
        endTime: vnTime(7, 19, 0),
        status: 'SCHEDULED',
      });
      await mkSession('k15-s3', {
        classId: classes['PN-CB1-K15'].id,
        sessionNumber: 3,
        topicId: topicsByKey['PIANO-CB1'][2].id,
        roomId: rooms['P-101'].id,
        assignedTeacherId: 'demo-staff-teacher',
        startTime: vnTime(11, 18, 0),
        endTime: vnTime(11, 19, 0),
        status: 'SCHEDULED',
      });

      // GT-CB1-K05 (Guitar — GV Đức Minh, P-201)
      await mkSession('gt-s1-locked', {
        classId: classes['GT-CB1-K05'].id,
        sessionNumber: 1,
        topicId: topicsByKey['GUITAR-CB1'][0].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-minh',
        startTime: vnTime(-4, 16, 0),
        endTime: vnTime(-4, 17, 0),
        status: 'LOCKED',
      });
      await mkSession('gt-s1-today', {
        classId: classes['GT-CB1-K05'].id,
        sessionNumber: 2,
        topicId: topicsByKey['GUITAR-CB1'][1].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-minh',
        startTime: vnTime(0, 16, 0),
        endTime: vnTime(0, 17, 0),
        status: 'SCHEDULED',
      });
      await mkSession('gt-s2', {
        classId: classes['GT-CB1-K05'].id,
        sessionNumber: 3,
        topicId: topicsByKey['GUITAR-CB1'][2].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-minh',
        startTime: vnTime(3, 16, 0),
        endTime: vnTime(3, 17, 0),
        status: 'SCHEDULED',
      });

      // PN-11-K03 (1:1 Piano — GV Mai Anh, P-103)
      await mkSession('pn11-s1-locked', {
        classId: classes['PN-11-K03'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-11'][0].id,
        roomId: rooms['P-103'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(-5, 10, 0),
        endTime: vnTime(-5, 11, 0),
        status: 'LOCKED',
      });
      await mkSession('pn11-s2-today', {
        classId: classes['PN-11-K03'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-11'][1].id,
        roomId: rooms['P-103'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(0, 10, 0),
        endTime: vnTime(0, 11, 0),
        status: 'SCHEDULED',
      });
      await mkSession('pn11-s3', {
        classId: classes['PN-11-K03'].id,
        sessionNumber: 3,
        topicId: topicsByKey['PIANO-11'][2].id,
        roomId: rooms['P-103'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(4, 10, 0),
        endTime: vnTime(4, 11, 0),
        status: 'SCHEDULED',
      });

      // VL-CB1-K01 (Violin ONGOING — GV Mai Anh, P-202)
      await mkSession('vl1-s1', {
        classId: classes['VL-CB1-K01'].id,
        sessionNumber: 1,
        topicId: topicsByKey['VIOLIN-CB1'][0].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(-6, 17, 0),
        endTime: vnTime(-6, 18, 0),
        status: 'LOCKED',
      });
      await mkSession('vl1-makeup-past', {
        classId: classes['VL-CB1-K01'].id,
        sessionNumber: 99,
        topicId: topicsByKey['VIOLIN-CB1'][0].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(-4, 10, 0),
        endTime: vnTime(-4, 11, 0),
        status: 'LOCKED',
        isPrivateMakeupSession: true,
        roomNote: 'Buổi học bù riêng đã hoàn thành của Vũ Phương Linh.',
      });
      await mkSession('vl1-s2', {
        classId: classes['VL-CB1-K01'].id,
        sessionNumber: 2,
        topicId: topicsByKey['VIOLIN-CB1'][1].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(-3, 17, 0),
        endTime: vnTime(-3, 18, 0),
        status: 'LOCKED',
      });
      await mkSession('vl1-s3-today', {
        classId: classes['VL-CB1-K01'].id,
        sessionNumber: 3,
        topicId: topicsByKey['VIOLIN-CB1'][2].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(0, 17, 0),
        endTime: vnTime(0, 18, 0),
        status: 'SCHEDULED',
      });
      await mkSession('vl1-s4', {
        classId: classes['VL-CB1-K01'].id,
        sessionNumber: 4,
        topicId: topicsByKey['VIOLIN-CB1'][3].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(3, 17, 0),
        endTime: vnTime(3, 18, 0),
        status: 'SCHEDULED',
      });
      await mkSession('vl1-s5', {
        classId: classes['VL-CB1-K01'].id,
        sessionNumber: 5,
        topicId: topicsByKey['VIOLIN-CB1'][0].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(7, 17, 0),
        endTime: vnTime(7, 18, 0),
        status: 'SCHEDULED',
      });

      // DR-CB1-K02 (Drums ONGOING — GV Quốc Hưng, P-201)
      await mkSession('dr2-s1', {
        classId: classes['DR-CB1-K02'].id,
        sessionNumber: 1,
        topicId: topicsByKey['DRUMS-CB1'][0].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(-5, 18, 0),
        endTime: vnTime(-5, 19, 0),
        status: 'LOCKED',
      });
      await mkSession('dr2-s2', {
        classId: classes['DR-CB1-K02'].id,
        sessionNumber: 2,
        topicId: topicsByKey['DRUMS-CB1'][1].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(-1, 18, 0),
        endTime: vnTime(-1, 19, 0),
        status: 'LOCKED',
      });
      await mkSession('dr2-s3-today', {
        classId: classes['DR-CB1-K02'].id,
        sessionNumber: 3,
        topicId: topicsByKey['DRUMS-CB1'][2].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(0, 18, 30),
        endTime: vnTime(0, 19, 30),
        status: 'SCHEDULED',
      });
      await mkSession('dr2-s4', {
        classId: classes['DR-CB1-K02'].id,
        sessionNumber: 4,
        topicId: topicsByKey['DRUMS-CB1'][3].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(2, 18, 0),
        endTime: vnTime(2, 19, 0),
        status: 'SCHEDULED',
      });
      await mkSession('dr2-s5', {
        classId: classes['DR-CB1-K02'].id,
        sessionNumber: 5,
        topicId: topicsByKey['DRUMS-CB1'][0].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(5, 18, 0),
        endTime: vnTime(5, 19, 0),
        status: 'SCHEDULED',
      });

      // TN-CB1-K04 (Vocal ONLINE ENROLLING — GV Thanh Thảo)
      await mkSession('tn4-s1', {
        classId: classes['TN-CB1-K04'].id,
        sessionNumber: 1,
        topicId: topicsByKey['VOCAL-CB1'][0].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(1, 19, 30),
        endTime: vnTime(1, 20, 30),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://meet.google.com/harmony-tn-cb1-k04',
        meetingPlatform: 'GOOGLE_MEET',
      });
      await mkSession('tn4-s2', {
        classId: classes['TN-CB1-K04'].id,
        sessionNumber: 2,
        topicId: topicsByKey['VOCAL-CB1'][1].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(4, 19, 30),
        endTime: vnTime(4, 20, 30),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://meet.google.com/harmony-tn-cb1-k04',
        meetingPlatform: 'GOOGLE_MEET',
      });
      await mkSession('tn4-s3', {
        classId: classes['TN-CB1-K04'].id,
        sessionNumber: 3,
        topicId: topicsByKey['VOCAL-CB1'][2].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(8, 19, 30),
        endTime: vnTime(8, 20, 30),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://meet.google.com/harmony-tn-cb1-k04',
        meetingPlatform: 'GOOGLE_MEET',
      });

      // DR-CB1-K03 (Drums ENROLLING — GV Quốc Hưng, P-201)
      await mkSession('dr3-s1', {
        classId: classes['DR-CB1-K03'].id,
        sessionNumber: 1,
        topicId: topicsByKey['DRUMS-CB1'][0].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(1, 10, 0),
        endTime: vnTime(1, 11, 0),
        status: 'SCHEDULED',
      });
      await mkSession('dr3-s2', {
        classId: classes['DR-CB1-K03'].id,
        sessionNumber: 2,
        topicId: topicsByKey['DRUMS-CB1'][1].id, // T02 — eligible makeup for Duy Anh!
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(4, 10, 0),
        endTime: vnTime(4, 11, 0),
        status: 'SCHEDULED',
      });
      await mkSession('dr3-s3', {
        classId: classes['DR-CB1-K03'].id,
        sessionNumber: 3,
        topicId: topicsByKey['DRUMS-CB1'][2].id,
        roomId: rooms['P-201'].id,
        assignedTeacherId: 'demo-staff-hung',
        startTime: vnTime(8, 10, 0),
        endTime: vnTime(8, 11, 0),
        status: 'SCHEDULED',
      });

      // VL-CB1-K02 (Violin ENROLLING — GV Mai Anh, P-202, 08:30–09:30 to keep 30m gap from 10:00)
      await mkSession('vl2-s1', {
        classId: classes['VL-CB1-K02'].id,
        sessionNumber: 1,
        topicId: topicsByKey['VIOLIN-CB1'][0].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(1, 8, 30),
        endTime: vnTime(1, 9, 30),
        status: 'SCHEDULED',
      });
      await mkSession('vl2-s2', {
        classId: classes['VL-CB1-K02'].id,
        sessionNumber: 2,
        topicId: topicsByKey['VIOLIN-CB1'][1].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(5, 8, 30),
        endTime: vnTime(5, 9, 30),
        status: 'SCHEDULED',
      });
      await mkSession('vl2-s3', {
        classId: classes['VL-CB1-K02'].id,
        sessionNumber: 3,
        topicId: topicsByKey['VIOLIN-CB1'][2].id,
        roomId: rooms['P-202'].id,
        assignedTeacherId: 'demo-staff-mai',
        startTime: vnTime(8, 8, 30),
        endTime: vnTime(8, 9, 30),
        status: 'SCHEDULED',
      });

      // PN-11-K04 (Piano 1:1 ONLINE Zoom — GV Thanh Thảo)
      await mkSession('pn11k4-s1', {
        classId: classes['PN-11-K04'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-CB1'][0].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(-4, 19, 0),
        endTime: vnTime(-4, 20, 0),
        status: 'LOCKED',
        onlineMeetingUrl: 'https://zoom.us/j/98451236789',
        meetingPlatform: 'ZOOM',
      });
      await mkSession('pn11k4-s2-today', {
        classId: classes['PN-11-K04'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-CB1'][1].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(0, 14, 0),
        endTime: vnTime(0, 15, 0),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://zoom.us/j/98451236789',
        meetingPlatform: 'ZOOM',
      });
      await mkSession('pn11k4-s3', {
        classId: classes['PN-11-K04'].id,
        sessionNumber: 3,
        topicId: topicsByKey['PIANO-CB1'][2].id,
        roomId: null,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(3, 19, 0),
        endTime: vnTime(3, 20, 0),
        status: 'SCHEDULED',
        onlineMeetingUrl: 'https://zoom.us/j/98451236789',
        meetingPlatform: 'ZOOM',
      });

      // PN-CB1-K11 (Piano COMPLETED — GV Thanh Thảo, P-302, all past LOCKED)
      await mkSession('k11-s1', {
        classId: classes['PN-CB1-K11'].id,
        sessionNumber: 1,
        topicId: topicsByKey['PIANO-CB1'][0].id,
        roomId: rooms['P-302'].id,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(-14, 14, 0),
        endTime: vnTime(-14, 15, 0),
        status: 'LOCKED',
      });
      await mkSession('k11-s2', {
        classId: classes['PN-CB1-K11'].id,
        sessionNumber: 2,
        topicId: topicsByKey['PIANO-CB1'][1].id,
        roomId: rooms['P-302'].id,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(-10, 14, 0),
        endTime: vnTime(-10, 15, 0),
        status: 'LOCKED',
      });
      await mkSession('k11-s3', {
        classId: classes['PN-CB1-K11'].id,
        sessionNumber: 3,
        topicId: topicsByKey['PIANO-CB1'][5].id,
        roomId: rooms['P-302'].id,
        assignedTeacherId: 'demo-staff-thao',
        startTime: vnTime(-7, 14, 0),
        endTime: vnTime(-7, 15, 0),
        status: 'LOCKED',
      });

      // 8. Enrollments & Receipts
      const enrollments = {};
      let enrollIdx = 1;
      const createEnrollmentWithReceipt = async (key, studentAlias, classCode, fee, method, bankRef = null, status = 'ACTIVE') => {
        const idx = enrollIdx++;
        const codeNum = String(idx).padStart(2, '0');
        const st = students[studentAlias];
        const cls = classes[classCode];
        const en = await tx.enrollment.create({
          data: {
            enrollmentCode: `GD-2026-${codeNum}`,
            studentId: st.id,
            classId: cls.id,
            status,
            agreedTuitionFee: fee,
            appliedMinLeaveNoticeHours: 24,
            appliedMakeupExpiryDays: 30,
            idempotencyKey: `seed-enroll-${key}`,
          },
        });
        await tx.receipt.create({
          data: {
            receiptCode: `PT-2026-${codeNum}`,
            enrollmentId: en.id,
            payerName: st.fullName,
            amount: fee,
            paymentMethod: method,
            bankReference: bankRef,
            idempotencyKey: `seed-pay-${key}`,
            createdByStaffId: 'demo-staff-staff',
          },
        });
        enrollments[key] = en;
        return en;
      };

      // K12: An, Hà My, Gia Huy (3/5)
      await createEnrollmentWithReceipt('an-k12', 'an', 'PN-CB1-K12', 2400000, 'CASH');
      await createEnrollmentWithReceipt('hamy-k12', 'hamy', 'PN-CB1-K12', 2400000, 'BANK_TRANSFER', 'VCB-202611-0001');
      await createEnrollmentWithReceipt('giahuy-k12', 'giahuy', 'PN-CB1-K12', 2400000, 'CASH');

      // K02 (Online): Bình, Bảo Ngọc, Khánh Vy (3/5)
      await createEnrollmentWithReceipt('binh-k02', 'binh', 'TN-CB1-K02', 2400000, 'BANK_TRANSFER', 'VCB-202611-0002');
      await createEnrollmentWithReceipt('baongoc-k02', 'baongoc', 'TN-CB1-K02', 2400000, 'BANK_TRANSFER', 'TCB-202611-0003');
      await createEnrollmentWithReceipt('khanhvy-k02', 'khanhvy', 'TN-CB1-K02', 2400000, 'CASH');

      // K14: Minh Khôi, Thảo Nhi (2/4 effective)
      await createEnrollmentWithReceipt('minhkhoi-k14', 'minhkhoi', 'PN-CB1-K14', 2400000, 'CASH');
      await createEnrollmentWithReceipt('thaonhi-k14', 'thaonhi', 'PN-CB1-K14', 2400000, 'BANK_TRANSFER', 'ACB-202611-0004');

      // K13: Hà My, Gia Huy, Minh Khôi (3 regular + 1 confirmed makeup on s2-full = 4/4!)
      await createEnrollmentWithReceipt('hamy-k13', 'hamy', 'PN-CB1-K13', 2400000, 'CASH');
      await createEnrollmentWithReceipt('giahuy-k13', 'giahuy', 'PN-CB1-K13', 2400000, 'CASH');
      await createEnrollmentWithReceipt('minhkhoi-k13', 'minhkhoi', 'PN-CB1-K13', 2400000, 'CASH');

      // K15 (ENROLLING): 4/5 enrolled -> exactly 1 last seat remaining!
      await createEnrollmentWithReceipt('giahuy-k15', 'giahuy', 'PN-CB1-K15', 2400000, 'BANK_TRANSFER', 'VCB-202611-0005');
      await createEnrollmentWithReceipt('baongoc-k15', 'baongoc', 'PN-CB1-K15', 2400000, 'CASH');
      await createEnrollmentWithReceipt('minhkhoi-k15', 'minhkhoi', 'PN-CB1-K15', 2400000, 'CASH');
      await createEnrollmentWithReceipt('thaonhi-k15', 'thaonhi', 'PN-CB1-K15', 2400000, 'BANK_TRANSFER', 'MB-202611-0006');

      // GT-CB1-K05: Khánh Vy, Quang Vinh (2/5)
      await createEnrollmentWithReceipt('khanhvy-gt', 'khanhvy', 'GT-CB1-K05', 2400000, 'CASH');
      await createEnrollmentWithReceipt('quangvinh-gt', 'quangvinh', 'GT-CB1-K05', 2400000, 'BANK_TRANSFER', 'VCB-202611-0007');

      // PN-11-K03 (1:1): Bảo Trâm (1/1)
      await createEnrollmentWithReceipt('baotram-11', 'baotram', 'PN-11-K03', 6000000, 'BANK_TRANSFER', 'VCB-202611-0008');

      // VL-CB1-K01 (Violin): Minh Thư, Thảo Chi, Phương Linh (3/4)
      await createEnrollmentWithReceipt('minhthu-vl1', 'minhthu', 'VL-CB1-K01', 2600000, 'BANK_TRANSFER', 'VCB-202611-0009');
      await createEnrollmentWithReceipt('thaochi-vl1', 'thaochi', 'VL-CB1-K01', 2600000, 'BANK_TRANSFER', 'TCB-202611-0010');
      await createEnrollmentWithReceipt('phuonglinh-vl1', 'phuonglinh', 'VL-CB1-K01', 2600000, 'CASH');

      // DR-CB1-K02 (Drums FULL 3/3): Gia Khang, Duy Anh, Hoàng Nam
      await createEnrollmentWithReceipt('giakhang-dr2', 'giakhang', 'DR-CB1-K02', 2500000, 'CASH');
      await createEnrollmentWithReceipt('duyanh-dr2', 'duyanh', 'DR-CB1-K02', 2500000, 'BANK_TRANSFER', 'ACB-202611-0011');
      await createEnrollmentWithReceipt('hoangnam-dr2', 'hoangnam_hv', 'DR-CB1-K02', 2500000, 'BANK_TRANSFER', 'MB-202611-0012');

      // TN-CB1-K04 (Online Vocal ENROLLING): Thảo Chi, Khánh Linh (2/5)
      await createEnrollmentWithReceipt('thaochi-tn4', 'thaochi', 'TN-CB1-K04', 2400000, 'BANK_TRANSFER', 'VCB-202611-0013');
      await createEnrollmentWithReceipt('khanhlinh-tn4', 'khanhlinh', 'TN-CB1-K04', 2400000, 'CASH');

      // DR-CB1-K03 (Drums ENROLLING): Gia Bảo, Ngọc Hân (2/3)
      await createEnrollmentWithReceipt('giabao-dr3', 'giabao', 'DR-CB1-K03', 2500000, 'BANK_TRANSFER', 'VCB-202611-0014');
      await createEnrollmentWithReceipt('ngochan-dr3', 'ngochan', 'DR-CB1-K03', 2500000, 'CASH');

      // VL-CB1-K02 (Violin ENROLLING): Gia Bảo, Ngọc Hân (2/4)
      await createEnrollmentWithReceipt('giabao-vl2', 'giabao', 'VL-CB1-K02', 2600000, 'CASH');
      await createEnrollmentWithReceipt('ngochan-vl2', 'ngochan', 'VL-CB1-K02', 2600000, 'BANK_TRANSFER', 'TCB-202611-0015');

      // PN-11-K04 (1:1 Online Zoom): Khánh Linh (1/1)
      await createEnrollmentWithReceipt('khanhlinh-pn11k4', 'khanhlinh', 'PN-11-K04', 6000000, 'BANK_TRANSFER', 'VCB-202611-0016');

      // PN-CB1-K11 (COMPLETED): Minh Thư, Thảo Chi
      await createEnrollmentWithReceipt('minhthu-k11', 'minhthu', 'PN-CB1-K11', 2400000, 'CASH', null, 'COMPLETED');
      await createEnrollmentWithReceipt('thaochi-k11', 'thaochi', 'PN-CB1-K11', 2400000, 'BANK_TRANSFER', 'MB-202611-0017', 'COMPLETED');

      // 9. Attendance, Skill Assessments, Leave Requests & Makeup Rights
      // K12 S1 (LOCKED): An, Hà My, Gia Huy present + assessments
      for (const [alias, enKey, attNote] of [
        ['an', 'an-k12', 'Tư thế ngồi chuẩn, đếm nhịp đều.'],
        ['hamy', 'hamy-k12', 'Hoàn thành bài luyện 5 ngón rất tốt.'],
        ['giahuy', 'giahuy-k12', 'Cần thả lỏng cổ tay trái hơn.'],
      ]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['k12-s1'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: attNote,
            lockedByTeacherId: 'demo-staff-teacher',
            lockedAt: vnTime(-7, 19, 5),
          },
        });
      }
      const anSkill1 = await tx.skillAssessment.create({
        data: {
          studentId: students['an'].id,
          enrollmentId: enrollments['an-k12'].id,
          actualSessionId: sessions['k12-s1'].id,
          skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
          practiceSegment: 'Bài luyện 5 ngón tay phải & trái',
          level: 'ACHIEVED',
          comment: 'Nhận biết nốt Đô-Son khóa Sol nhanh và chính xác.',
          assessedByTeacherId: 'demo-staff-teacher',
          assessedAt: vnTime(-7, 19, 5),
        },
      });
      await tx.skillAssessment.createMany({
        data: [
          {
            studentId: students['an'].id,
            enrollmentId: enrollments['an-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][1].id,
            practiceSegment: 'Đếm nhịp 4/4 với metronome 72 BPM',
            level: 'PRACTICING',
            comment: 'Giữ đều phách 1-3, cần chú ý phách 4 khi đổi dòng.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['an'].id,
            enrollmentId: enrollments['an-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][2].id,
            practiceSegment: 'Bài luyện phối hợp hai tay Hanón #1',
            level: 'PRACTICING',
            comment: 'Tay phải đi giai điệu đều, tay trái cần giữ nốt trắng tròn nhịp hơn.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['an'].id,
            enrollmentId: enrollments['an-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][3].id,
            practiceSegment: 'Dáng ngón cong tự nhiên trên quãng C5',
            level: 'ACHIEVED',
            comment: 'Tư thế lưng thẳng, cổ tay thả lỏng tốt.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          // Hà My K12 — S1
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
            practiceSegment: 'Bài đọc thị tấu khóa Sol & Fa',
            level: 'ACHIEVED',
            comment: 'Đọc nốt chuẩn và phản xạ nhanh khi chuyển tay.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][1].id,
            practiceSegment: 'Metronome 72 BPM nhịp 4/4',
            level: 'PRACTICING',
            comment: 'Cần giữ tốc độ ổn định ở ô nhịp chuyển hợp âm.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][2].id,
            practiceSegment: 'Ghép hai tay đoạn 4 ô nhịp đầu',
            level: 'PRACTICING',
            comment: 'Đang ghép mượt 4 ô nhịp đầu tiên.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][3].id,
            practiceSegment: 'Dáng ngón Hanón bài 1',
            level: 'ACHIEVED',
            comment: 'Đầu ngón chắc, không bị gãy khớp đốt ngón.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          // Gia Huy K12 — S1
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
            practiceSegment: 'Bài đọc thị tấu số 1',
            level: 'PRACTICING',
            comment: 'Đọc đúng khóa Sol, đang luyện thêm nốt trầm khóa Fa.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][1].id,
            practiceSegment: 'Đếm nhịp 4/4 cùng metronome 70 BPM',
            level: 'PRACTICING',
            comment: 'Cần đếm thành tiếng khi bắt đầu câu nhạc mới.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k12'].id,
            actualSessionId: sessions['k12-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][3].id,
            practiceSegment: 'Thả lỏng cổ tay trái trên phím trắng',
            level: 'PRACTICING',
            comment: 'Vai thả lỏng hơn cuối buổi, tiếp tục duy trì.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-7, 19, 5),
          },
        ],
      });

      // K12 S2 (LOCKED): An ABSENT with valid LeaveRequest >= 24h -> PENDING_SLOT MakeupRight!
      await tx.attendance.create({
        data: {
          sessionId: sessions['k12-s2'].id,
          studentId: students['an'].id,
          enrollmentId: enrollments['an-k12'].id,
          status: 'ABSENT',
          note: 'Đã báo nghỉ trước 30 giờ do lịch thi ở trường.',
          lockedByTeacherId: 'demo-staff-teacher',
          lockedAt: vnTime(-3, 19, 5),
        },
      });
      const anLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['an-k12'].id,
          originalSessionId: sessions['k12-s2'].id,
          reason: 'Bận kiểm tra giữa kỳ tại trường tiểu học',
          contactChannel: 'Zalo phụ huynh',
          reportedAt: vnTime(-4, 12, 0),
          recordedAt: vnTime(-4, 12, 15),
          recordedByStaffId: 'demo-staff-staff',
        },
      });
      const anRight = await tx.makeupRight.create({
        data: {
          enrollmentId: enrollments['an-k12'].id,
          originalSessionId: sessions['k12-s2'].id,
          leaveRequestId: anLeave.id,
          expiresAt: vnTime(27, 19, 0),
          status: 'PENDING_SLOT',
        },
      });
      for (const [alias, enKey] of [['hamy', 'hamy-k12'], ['giahuy', 'giahuy-k12']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['k12-s2'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Chuyển hợp âm C-F khá mượt.',
            lockedByTeacherId: 'demo-staff-teacher',
            lockedAt: vnTime(-3, 19, 5),
          },
        });
      }
      // K12 S2 Assessments (showing progression from S1!)
      await tx.skillAssessment.createMany({
        data: [
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k12'].id,
            actualSessionId: sessions['k12-s2'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][1].id,
            practiceSegment: 'Etude nhịp 4/4 số 2 · 76 BPM',
            level: 'ACHIEVED',
            comment: 'Giữ nhịp rất chắc khi chuyển hợp âm C-F, tiến bộ rõ so với buổi 1.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-3, 19, 5),
          },
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k12'].id,
            actualSessionId: sessions['k12-s2'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][2].id,
            practiceSegment: 'Chuyển ngón C Major & ghép tay trái',
            level: 'ACHIEVED',
            comment: 'Phối hợp hai tay đồng đều, sắc thái sạch tiếng.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-3, 19, 5),
          },
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k12'].id,
            actualSessionId: sessions['k12-s2'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
            practiceSegment: 'Đọc nốt hợp âm C-F khóa Sol & Fa',
            level: 'ACHIEVED',
            comment: 'Nhận diện đúng nốt trầm Đô-Fa trên khóa Fa.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-3, 19, 5),
          },
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k12'].id,
            actualSessionId: sessions['k12-s2'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][2].id,
            practiceSegment: 'Ghép hai tay nhịp 4/4 đoạn 8 ô',
            level: 'PRACTICING',
            comment: 'Đã ghép được trọn câu đầu, cần luyện thêm đoạn nối.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-3, 19, 5),
          },
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k12'].id,
            actualSessionId: sessions['k12-s2'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][3].id,
            practiceSegment: 'Tư thế cổ tay chuyển ngón C-F',
            level: 'ACHIEVED',
            comment: 'Tay trái thả lỏng hẳn, giữ thế bàn tay vòm đẹp.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-3, 19, 5),
          },
        ],
      });

      // K02 S1 (LOCKED): Binh, Bao Ngoc, Khanh Vy PRESENT + enriched vocal assessments
      for (const [alias, enKey] of [['binh', 'binh-k02'], ['baongoc', 'baongoc-k02'], ['khanhvy', 'khanhvy-k02']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['k02-s1'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Micro rõ, tương tác trực tuyến ổn định.',
            lockedByTeacherId: 'demo-staff-teacher',
            lockedAt: vnTime(-6, 20, 35),
          },
        });
      }
      await tx.skillAssessment.createMany({
        data: [
          {
            studentId: students['binh'].id,
            enrollmentId: enrollments['binh-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][0].id,
            practiceSegment: 'Bài xì hơi S-Z 12 giây',
            level: 'ACHIEVED',
            comment: 'Giữ hơi ổn định suốt 14 giây, không nhô vai.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          {
            studentId: students['binh'].id,
            enrollmentId: enrollments['binh-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][1].id,
            practiceSegment: 'Mẫu luyện thanh 5 nốt Đô-Son',
            level: 'PRACTICING',
            comment: 'Cao độ nốt Son hơi căng khi chuyển giọng.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          {
            studentId: students['binh'].id,
            enrollmentId: enrollments['binh-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][2].id,
            practiceSegment: 'Đọc nguyên âm A-E-I-O-U mở hàm',
            level: 'ACHIEVED',
            comment: 'Khẩu hình mở dọc tốt, phát âm rõ ràng qua micro.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          {
            studentId: students['binh'].id,
            enrollmentId: enrollments['binh-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][3].id,
            practiceSegment: 'Câu hát mở đầu ca khúc giọng trung',
            level: 'PRACTICING',
            comment: 'Giữ sắc thái nhẹ nhàng tự nhiên, cần nhấn nhẹ phách mạnh.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          // Bảo Ngọc K02
          {
            studentId: students['baongoc'].id,
            enrollmentId: enrollments['baongoc-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][0].id,
            practiceSegment: 'Lấy hơi hoành 4 nhịp',
            level: 'ACHIEVED',
            comment: 'Lấy hơi sâu, phân phối hơi câu dài mượt mà.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          {
            studentId: students['baongoc'].id,
            enrollmentId: enrollments['baongoc-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][1].id,
            practiceSegment: 'Mẫu luyện thanh quãng 5 Đô-Son',
            level: 'ACHIEVED',
            comment: 'Bắt cao độ chuẩn ngay từ nốt đầu tiên.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          {
            studentId: students['baongoc'].id,
            enrollmentId: enrollments['baongoc-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][2].id,
            practiceSegment: 'Nhả chữ nguyên âm tròn tiếng',
            level: 'PRACTICING',
            comment: 'Âm I và E cần mở khoang miệng sáng hơn.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          // Khánh Vy K02
          {
            studentId: students['khanhvy'].id,
            enrollmentId: enrollments['khanhvy-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][0].id,
            practiceSegment: 'Bài xì hơi S-Z 12 giây',
            level: 'PRACTICING',
            comment: 'Giữ hơi được 10 giây, tập thêm thả lỏng ngực.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
          {
            studentId: students['khanhvy'].id,
            enrollmentId: enrollments['khanhvy-k02'].id,
            actualSessionId: sessions['k02-s1'].id,
            skillReferenceId: skillsByKey['VOCAL-CB1'][2].id,
            practiceSegment: 'Đoạn điệp khúc thực hành',
            level: 'ACHIEVED',
            comment: 'Phát âm rõ nét và cảm âm tốt.',
            assessedByTeacherId: 'demo-staff-teacher',
            assessedAt: vnTime(-6, 20, 35),
          },
        ],
      });

      // K14 S1 (LOCKED) + Assessments for Minh Khôi + Confirmed MakeupBooking filling K13 S2 (4/4)
      await tx.attendance.create({
        data: {
          sessionId: sessions['k14-s1'].id,
          studentId: students['minhkhoi'].id,
          enrollmentId: enrollments['minhkhoi-k14'].id,
          status: 'PRESENT',
          note: 'Đọc nốt hai tay rất tiến bộ.',
          lockedByTeacherId: 'demo-staff-mai',
          lockedAt: vnTime(-2, 16, 35),
        },
      });
      await tx.skillAssessment.createMany({
        data: [
          {
            studentId: students['minhkhoi'].id,
            enrollmentId: enrollments['minhkhoi-k14'].id,
            actualSessionId: sessions['k14-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
            practiceSegment: 'Bài đọc thị tấu hai khóa',
            level: 'ACHIEVED',
            comment: 'Đọc nốt chính xác và tự tin.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-2, 16, 35),
          },
          {
            studentId: students['minhkhoi'].id,
            enrollmentId: enrollments['minhkhoi-k14'].id,
            actualSessionId: sessions['k14-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][1].id,
            practiceSegment: 'Metronome 74 BPM',
            level: 'ACHIEVED',
            comment: 'Giữ nhịp rất vững suốt cả đoạn.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-2, 16, 35),
          },
          {
            studentId: students['minhkhoi'].id,
            enrollmentId: enrollments['minhkhoi-k14'].id,
            actualSessionId: sessions['k14-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][2].id,
            practiceSegment: 'Tiểu phẩm C Major 8 ô nhịp',
            level: 'PRACTICING',
            comment: 'Cần cân đối âm lượng tay trái nhẹ hơn tay phải.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-2, 16, 35),
          },
          {
            studentId: students['minhkhoi'].id,
            enrollmentId: enrollments['minhkhoi-k14'].id,
            actualSessionId: sessions['k14-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][3].id,
            practiceSegment: 'Hanón bài 1 & 2',
            level: 'ACHIEVED',
            comment: 'Dáng ngón tròn đều, lực nhấn cân bằng.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-2, 16, 35),
          },
        ],
      });

      // K13 S1 (LOCKED): Hà My, Gia Huy, Minh Khôi PRESENT + Piano assessments
      for (const [alias, enKey] of [['hamy', 'hamy-k13'], ['giahuy', 'giahuy-k13'], ['minhkhoi', 'minhkhoi-k13']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['k13-s1'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Hoàn thành tốt nội dung buổi 1 tại phòng P-102.',
            lockedByTeacherId: 'demo-staff-mai',
            lockedAt: vnTime(-4, 15, 5),
          },
        });
      }
      await tx.skillAssessment.createMany({
        data: [
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k13'].id,
            actualSessionId: sessions['k13-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
            practiceSegment: 'Đọc nốt hai khóa Đô-Son',
            level: 'ACHIEVED',
            comment: 'Đọc trôi chảy ngay lượt đầu.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-4, 15, 5),
          },
          {
            studentId: students['hamy'].id,
            enrollmentId: enrollments['hamy-k13'].id,
            actualSessionId: sessions['k13-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][1].id,
            practiceSegment: 'Metronome 72 BPM',
            level: 'PRACTICING',
            comment: 'Đều nhịp ở 4 ô đầu, cần giữ nhịp cuối câu.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-4, 15, 5),
          },
          {
            studentId: students['giahuy'].id,
            enrollmentId: enrollments['giahuy-k13'].id,
            actualSessionId: sessions['k13-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][0].id,
            practiceSegment: 'Bài đọc thị tấu số 1',
            level: 'PRACTICING',
            comment: 'Đang củng cố phản xạ đọc khóa Fa.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-4, 15, 5),
          },
          {
            studentId: students['minhkhoi'].id,
            enrollmentId: enrollments['minhkhoi-k13'].id,
            actualSessionId: sessions['k13-s1'].id,
            skillReferenceId: skillsByKey['PIANO-CB1'][3].id,
            practiceSegment: 'Dáng ngón cong Hanón',
            level: 'ACHIEVED',
            comment: 'Ngón tay vững, đặt đúng vị trí phím.',
            assessedByTeacherId: 'demo-staff-mai',
            assessedAt: vnTime(-4, 15, 5),
          },
        ],
      });

      // GT-CB1-K05 S1 (LOCKED): Khánh Vy, Quang Vinh PRESENT + Guitar assessments
      for (const [alias, enKey] of [['khanhvy', 'khanhvy-gt'], ['quangvinh', 'quangvinh-gt']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['gt-s1-locked'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Rải dây buông đều, giữ đúng tư thế ôm đàn.',
            lockedByTeacherId: 'demo-staff-minh',
            lockedAt: vnTime(-4, 17, 5),
          },
        });
      }
      await tx.skillAssessment.createMany({
        data: [
          {
            studentId: students['khanhvy'].id,
            enrollmentId: enrollments['khanhvy-gt'].id,
            actualSessionId: sessions['gt-s1-locked'].id,
            skillReferenceId: skillsByKey['GUITAR-CB1'][0].id,
            practiceSegment: 'Vòng C – Am – F – G cơ bản',
            level: 'ACHIEVED',
            comment: 'Bấm tròn tiếng trên dây 1-3, ít chạm dây phụ.',
            assessedByTeacherId: 'demo-staff-minh',
            assessedAt: vnTime(-4, 17, 5),
          },
          {
            studentId: students['khanhvy'].id,
            enrollmentId: enrollments['khanhvy-gt'].id,
            actualSessionId: sessions['gt-s1-locked'].id,
            skillReferenceId: skillsByKey['GUITAR-CB1'][1].id,
            practiceSegment: 'Rải P-I-M-A điệu Ballad 4/4',
            level: 'PRACTICING',
            comment: 'Ngón cái P đều, luyện thêm ngón áp út A rõ tiếng.',
            assessedByTeacherId: 'demo-staff-minh',
            assessedAt: vnTime(-4, 17, 5),
          },
          {
            studentId: students['khanhvy'].id,
            enrollmentId: enrollments['khanhvy-gt'].id,
            actualSessionId: sessions['gt-s1-locked'].id,
            skillReferenceId: skillsByKey['GUITAR-CB1'][2].id,
            practiceSegment: 'Chuyển C sang Am theo phách',
            level: 'PRACTICING',
            comment: 'Chuyển mượt từ C sang Am, cần tăng tốc ở G sang C.',
            assessedByTeacherId: 'demo-staff-minh',
            assessedAt: vnTime(-4, 17, 5),
          },
          {
            studentId: students['quangvinh'].id,
            enrollmentId: enrollments['quangvinh-gt'].id,
            actualSessionId: sessions['gt-s1-locked'].id,
            skillReferenceId: skillsByKey['GUITAR-CB1'][0].id,
            practiceSegment: 'Vòng C – Am – F – G',
            level: 'PRACTICING',
            comment: 'Chú ý bấm gọn đầu ngón ở hợp âm F để không rè dây.',
            assessedByTeacherId: 'demo-staff-minh',
            assessedAt: vnTime(-4, 17, 5),
          },
          {
            studentId: students['quangvinh'].id,
            enrollmentId: enrollments['quangvinh-gt'].id,
            actualSessionId: sessions['gt-s1-locked'].id,
            skillReferenceId: skillsByKey['GUITAR-CB1'][1].id,
            practiceSegment: 'Rải dây buông P-I-M-A 4/4',
            level: 'ACHIEVED',
            comment: 'Tay phải giữ nhịp rất chắc và sáng tiếng.',
            assessedByTeacherId: 'demo-staff-minh',
            assessedAt: vnTime(-4, 17, 5),
          },
          {
            studentId: students['quangvinh'].id,
            enrollmentId: enrollments['quangvinh-gt'].id,
            actualSessionId: sessions['gt-s1-locked'].id,
            skillReferenceId: skillsByKey['GUITAR-CB1'][2].id,
            practiceSegment: 'Chuyển hợp âm C – Am – Em – G',
            level: 'PRACTICING',
            comment: 'Phản xạ chuyển tay tốt, giữ đều nhịp tay phải.',
            assessedByTeacherId: 'demo-staff-minh',
            assessedAt: vnTime(-4, 17, 5),
          },
        ],
      });
      await tx.attendance.create({
        data: {
          sessionId: sessions['k14-s1'].id,
          studentId: students['thaonhi'].id,
          enrollmentId: enrollments['thaonhi-k14'].id,
          status: 'ABSENT',
          note: 'Báo nghỉ hợp lệ.',
          lockedByTeacherId: 'demo-staff-mai',
          lockedAt: vnTime(-2, 16, 35),
        },
      });
      const nhiLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['thaonhi-k14'].id,
          originalSessionId: sessions['k14-s1'].id,
          reason: 'Gia đình đi khám sức khỏe định kỳ',
          contactChannel: 'Điện thoại quầy giáo vụ',
          reportedAt: vnTime(-4, 9, 0),
          recordedAt: vnTime(-4, 9, 5),
          recordedByStaffId: 'demo-staff-staff',
        },
      });
      const nhiRight = await tx.makeupRight.create({
        data: {
          enrollmentId: enrollments['thaonhi-k14'].id,
          originalSessionId: sessions['k14-s1'].id,
          leaveRequestId: nhiLeave.id,
          expiresAt: vnTime(26, 16, 30),
          status: 'SCHEDULED',
        },
      });
      await tx.makeupBooking.create({
        data: {
          makeupRightId: nhiRight.id,
          targetSessionId: sessions['k13-s2-full'].id, // Takes the 4th and final seat of P-102 in K13 S2!
          status: 'CONFIRMED',
          confirmedByStaffId: 'demo-staff-staff',
        },
      });

      // PN-11-K03 S1 (1:1): Bao Tram ABSENT with valid leave -> PENDING_SLOT 1:1 MakeupRight!
      await tx.attendance.create({
        data: {
          sessionId: sessions['pn11-s1-locked'].id,
          studentId: students['baotram'].id,
          enrollmentId: enrollments['baotram-11'].id,
          status: 'ABSENT',
          note: 'Xin nghỉ trước 36 giờ để tham dự hội thi trường.',
          lockedByTeacherId: 'demo-staff-mai',
          lockedAt: vnTime(-5, 11, 5),
        },
      });
      const tramLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['baotram-11'].id,
          originalSessionId: sessions['pn11-s1-locked'].id,
          reason: 'Tham dự hội thi văn nghệ cấp quận',
          contactChannel: 'Zalo phụ huynh',
          reportedAt: vnTime(-7, 18, 0),
          recordedAt: vnTime(-7, 18, 10),
          recordedByStaffId: 'demo-staff-staff',
        },
      });
      await tx.makeupRight.create({
        data: {
          enrollmentId: enrollments['baotram-11'].id,
          originalSessionId: sessions['pn11-s1-locked'].id,
          leaveRequestId: tramLeave.id,
          expiresAt: vnTime(25, 11, 0),
          status: 'PENDING_SLOT',
        },
      });

      // ---------------------------------------------------------------
      // Enriched Attendance, Progress, Leave & Full Makeup Lifecycle
      // ---------------------------------------------------------------
      // A. VL-CB1-K01 S1 (LOCKED): Minh Thư & Thảo Chi PRESENT; Phương Linh ABSENT with valid leave (>=24h) -> USED via past private makeup!
      for (const [alias, enKey] of [['minhthu', 'minhthu-vl1'], ['thaochi', 'thaochi-vl1']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['vl1-s1'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Tư thế đặt đàn vững, kéo vĩ thẳng đều trên dây buông.',
            lockedByTeacherId: 'demo-staff-mai',
            lockedAt: vnTime(-6, 18, 5),
          },
        });
      }
      await tx.attendance.create({
        data: {
          sessionId: sessions['vl1-s1'].id,
          studentId: students['phuonglinh'].id,
          enrollmentId: enrollments['phuonglinh-vl1'].id,
          status: 'ABSENT',
          note: 'Đã báo nghỉ trước 36 giờ, chờ xếp bù bài T01.',
          lockedByTeacherId: 'demo-staff-mai',
          lockedAt: vnTime(-6, 18, 5),
        },
      });
      const linhLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['phuonglinh-vl1'].id,
          originalSessionId: sessions['vl1-s1'].id,
          reason: 'Tham gia sinh hoạt ngoại khóa tại trường',
          contactChannel: 'Zalo phụ huynh',
          reportedAt: vnTime(-8, 5, 0),
          recordedAt: vnTime(-8, 5, 20),
          recordedByStaffId: 'demo-staff-linh',
        },
      });
      const linhRight = await tx.makeupRight.create({
        data: {
          enrollmentId: enrollments['phuonglinh-vl1'].id,
          originalSessionId: sessions['vl1-s1'].id,
          leaveRequestId: linhLeave.id,
          expiresAt: vnTime(24, 18, 0),
          status: 'USED',
          revocationOrExtensionReason: 'Đã gia hạn thêm 5 ngày và hoàn tất buổi bù riêng.',
        },
      });
      const linhBooking = await tx.makeupBooking.create({
        data: {
          makeupRightId: linhRight.id,
          targetSessionId: sessions['vl1-makeup-past'].id,
          status: 'ATTENDED',
          confirmedByStaffId: 'demo-staff-linh',
          confirmedAt: vnTime(-5, 10, 0),
        },
      });
      await tx.attendance.create({
        data: {
          sessionId: sessions['vl1-makeup-past'].id,
          studentId: students['phuonglinh'].id,
          enrollmentId: enrollments['phuonglinh-vl1'].id,
          makeupBookingId: linhBooking.id,
          status: 'PRESENT',
          note: 'Hoàn thành buổi học bù bài T01, kéo vĩ ổn định.',
          lockedByTeacherId: 'demo-staff-mai',
          lockedAt: vnTime(-4, 11, 5),
        },
      });
      // VL-CB1-K01 S2 (LOCKED): all 3 students PRESENT
      for (const [alias, enKey] of [['minhthu', 'minhthu-vl1'], ['thaochi', 'thaochi-vl1'], ['phuonglinh', 'phuonglinh-vl1']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['vl1-s2'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Bấm chuẩn ngón 1-2-3 trên dây La và Rê.',
            lockedByTeacherId: 'demo-staff-mai',
            lockedAt: vnTime(-3, 18, 5),
          },
        });
      }
      await tx.skillAssessment.createMany({
        data: [
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-vl1'].id, actualSessionId: sessions['vl1-s1'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][0].id, practiceSegment: 'Kéo dây buông A – D', level: 'PRACTICING', comment: 'Giữ vĩ tương đối thẳng, cần giảm lực ép gần gót vĩ.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-6, 18, 5) },
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-vl1'].id, actualSessionId: sessions['vl1-s2'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][0].id, practiceSegment: 'Kéo dây buông A – D – G', level: 'ACHIEVED', comment: 'Đường vĩ thẳng và âm thanh sáng, tiến bộ rõ rệt.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-3, 18, 5) },
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-vl1'].id, actualSessionId: sessions['vl1-s2'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][1].id, practiceSegment: 'Suzuki Book 1 · Bài 1', level: 'PRACTICING', comment: 'Cao độ ngón 1-2 chuẩn, đang chỉnh ngón 3 dây La.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-3, 18, 5) },
          { studentId: students['thaochi'].id, enrollmentId: enrollments['thaochi-vl1'].id, actualSessionId: sessions['vl1-s1'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][0].id, practiceSegment: 'Dây buông 4 phách chậm', level: 'ACHIEVED', comment: 'Âm sắc ấm, vai trái thả lỏng tốt.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-6, 18, 5) },
          { studentId: students['thaochi'].id, enrollmentId: enrollments['thaochi-vl1'].id, actualSessionId: sessions['vl1-s2'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][1].id, practiceSegment: 'Ngón 1-2-3 dây La & Rê', level: 'ACHIEVED', comment: 'Bấm chuẩn cao độ ngay lần đầu.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-3, 18, 5) },
          // Phương Linh's assessment from the ATTENDED makeup session maps back to her original enrollment!
          { studentId: students['phuonglinh'].id, enrollmentId: enrollments['phuonglinh-vl1'].id, actualSessionId: sessions['vl1-makeup-past'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][0].id, practiceSegment: 'Buổi học bù T01 · Dây buông A – D', level: 'PRACTICING', comment: 'Bù bài đầy đủ, nắm chắc tư thế cầm vĩ.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-4, 11, 5) },
          { studentId: students['phuonglinh'].id, enrollmentId: enrollments['phuonglinh-vl1'].id, actualSessionId: sessions['vl1-s2'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][0].id, practiceSegment: 'Chuyển dây A sang D mượt mà', level: 'ACHIEVED', comment: 'Đường vĩ thẳng đều, đã theo kịp nhịp lớp.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-3, 18, 5) },
          { studentId: students['phuonglinh'].id, enrollmentId: enrollments['phuonglinh-vl1'].id, actualSessionId: sessions['vl1-s2'].id, skillReferenceId: skillsByKey['VIOLIN-CB1'][1].id, practiceSegment: 'Suzuki Book 1 · Thế tay 1', level: 'PRACTICING', comment: 'Tiếp tục luyện tai nghe cao độ ngón 2.', assessedByTeacherId: 'demo-staff-mai', assessedAt: vnTime(-3, 18, 5) },
        ],
      });

      // B. DR-CB1-K02 S1 (LOCKED): Gia Khang ABSENT with LATE leave (<24h) -> NO MakeupRight (pending exception approval)
      await tx.attendance.create({
        data: {
          sessionId: sessions['dr2-s1'].id,
          studentId: students['giakhang'].id,
          enrollmentId: enrollments['giakhang-dr2'].id,
          status: 'ABSENT',
          note: 'Báo nghỉ muộn trước giờ học 6 tiếng do sốt nhẹ.',
          lockedByTeacherId: 'demo-staff-hung',
          lockedAt: vnTime(-5, 19, 5),
        },
      });
      const giakhangLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['giakhang-dr2'].id,
          originalSessionId: sessions['dr2-s1'].id,
          reason: 'Bị sốt nhẹ đột xuất trước giờ học',
          contactChannel: 'Điện thoại phụ huynh',
          reportedAt: vnTime(-5, 12, 0),
          recordedAt: vnTime(-5, 12, 10),
          recordedByStaffId: 'demo-staff-staff',
        },
      });
      for (const [alias, enKey] of [['duyanh', 'duyanh-dr2'], ['hoangnam_hv', 'hoangnam-dr2']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['dr2-s1'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Cầm dùi chuẩn, giữ nhịp 70 BPM ổn định.',
            lockedByTeacherId: 'demo-staff-hung',
            lockedAt: vnTime(-5, 19, 5),
          },
        });
      }
      // DR-CB1-K02 S2 (LOCKED): Duy Anh ABSENT with valid leave -> PENDING_SLOT expiring in 4 days!
      await tx.attendance.create({
        data: {
          sessionId: sessions['dr2-s2'].id,
          studentId: students['duyanh'].id,
          enrollmentId: enrollments['duyanh-dr2'].id,
          status: 'ABSENT',
          note: 'Báo nghỉ trước 28 giờ do lịch học thêm.',
          lockedByTeacherId: 'demo-staff-hung',
          lockedAt: vnTime(-1, 19, 5),
        },
      });
      const duyanhLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['duyanh-dr2'].id,
          originalSessionId: sessions['dr2-s2'].id,
          reason: 'Trùng lịch ôn thi học sinh giỏi tại trường',
          contactChannel: 'Zalo phụ huynh',
          reportedAt: vnTime(-2, 14, 0),
          recordedAt: vnTime(-2, 14, 15),
          recordedByStaffId: 'demo-staff-linh',
        },
      });
      const duyanhRight = await tx.makeupRight.create({
        data: {
          enrollmentId: enrollments['duyanh-dr2'].id,
          originalSessionId: sessions['dr2-s2'].id,
          leaveRequestId: duyanhLeave.id,
          expiresAt: vnTime(4, 19, 0),
          status: 'PENDING_SLOT',
        },
      });
      for (const [alias, enKey] of [['giakhang', 'giakhang-dr2'], ['hoangnam_hv', 'hoangnam-dr2']]) {
        await tx.attendance.create({
          data: {
            sessionId: sessions['dr2-s2'].id,
            studentId: students[alias].id,
            enrollmentId: enrollments[enKey].id,
            status: 'PRESENT',
            note: 'Phối hợp tay chân nhịp Rock 8 beat tốt.',
            lockedByTeacherId: 'demo-staff-hung',
            lockedAt: vnTime(-1, 19, 5),
          },
        });
      }
      await tx.skillAssessment.createMany({
        data: [
          { studentId: students['giakhang'].id, enrollmentId: enrollments['giakhang-dr2'].id, actualSessionId: sessions['dr2-s2'].id, skillReferenceId: skillsByKey['DRUMS-CB1'][1].id, practiceSegment: 'Rock Groove 8 beat', level: 'PRACTICING', comment: 'Giữ nhịp snare chắc, cần ổn định chân kick ở phách 3.', assessedByTeacherId: 'demo-staff-hung', assessedAt: vnTime(-1, 19, 5) },
          { studentId: students['duyanh'].id, enrollmentId: enrollments['duyanh-dr2'].id, actualSessionId: sessions['dr2-s1'].id, skillReferenceId: skillsByKey['DRUMS-CB1'][0].id, practiceSegment: 'Single Stroke 70 BPM', level: 'ACHIEVED', comment: 'Cổ tay nảy tự nhiên, âm lượng hai tay đồng đều.', assessedByTeacherId: 'demo-staff-hung', assessedAt: vnTime(-5, 19, 5) },
          { studentId: students['hoangnam_hv'].id, enrollmentId: enrollments['hoangnam-dr2'].id, actualSessionId: sessions['dr2-s1'].id, skillReferenceId: skillsByKey['DRUMS-CB1'][0].id, practiceSegment: 'Matched grip & Single Stroke', level: 'ACHIEVED', comment: 'Kỹ thuật cầm dùi rất chắc chắn.', assessedByTeacherId: 'demo-staff-hung', assessedAt: vnTime(-5, 19, 5) },
          { studentId: students['hoangnam_hv'].id, enrollmentId: enrollments['hoangnam-dr2'].id, actualSessionId: sessions['dr2-s2'].id, skillReferenceId: skillsByKey['DRUMS-CB1'][1].id, practiceSegment: 'Groove 8 beat 85 BPM', level: 'ACHIEVED', comment: 'Giữ tempo rất đều khi chơi liên tục 16 ô nhịp.', assessedByTeacherId: 'demo-staff-hung', assessedAt: vnTime(-1, 19, 5) },
        ],
      });

      // C. PN-11-K04 S1 (LOCKED Online Zoom): Khánh Linh PRESENT
      await tx.attendance.create({
        data: {
          sessionId: sessions['pn11k4-s1'].id,
          studentId: students['khanhlinh'].id,
          enrollmentId: enrollments['khanhlinh-pn11k4'].id,
          status: 'PRESENT',
          note: 'Kết nối Zoom rõ, góc quay thấy rõ hai bàn tay.',
          lockedByTeacherId: 'demo-staff-thao',
          lockedAt: vnTime(-4, 20, 5),
        },
      });
      await tx.skillAssessment.createMany({
        data: [
          { studentId: students['khanhlinh'].id, enrollmentId: enrollments['khanhlinh-pn11k4'].id, actualSessionId: sessions['pn11k4-s1'].id, skillReferenceId: skillsByKey['PIANO-CB1'][0].id, practiceSegment: 'Nhận diện khóa Sol online', level: 'PRACTICING', comment: 'Đọc nhanh nốt Đô-Son, luyện thêm quãng trầm.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-4, 20, 5) },
          { studentId: students['khanhlinh'].id, enrollmentId: enrollments['khanhlinh-pn11k4'].id, actualSessionId: sessions['pn11k4-s1'].id, skillReferenceId: skillsByKey['PIANO-CB1'][3].id, practiceSegment: 'Dáng ngón cong qua camera', level: 'ACHIEVED', comment: 'Tư thế ngồi chuẩn dù học trực tuyến tại nhà.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-4, 20, 5) },
        ],
      });

      // D. PN-CB1-K11 (COMPLETED): Minh Thư (ABSENT S1 -> EXPIRED makeup right) & Thảo Chi (all PRESENT, all ACHIEVED!)
      await tx.attendance.create({
        data: {
          sessionId: sessions['k11-s1'].id,
          studentId: students['minhthu'].id,
          enrollmentId: enrollments['minhthu-k11'].id,
          status: 'ABSENT',
          note: 'Báo nghỉ hợp lệ nhưng không xếp lịch bù trong thời hạn.',
          lockedByTeacherId: 'demo-staff-thao',
          lockedAt: vnTime(-14, 15, 5),
        },
      });
      const minhthuLeave = await tx.leaveRequest.create({
        data: {
          enrollmentId: enrollments['minhthu-k11'].id,
          originalSessionId: sessions['k11-s1'].id,
          reason: 'Gia đình đi công tác cuối tuần',
          contactChannel: 'Zalo phụ huynh',
          reportedAt: vnTime(-16, 8, 0),
          recordedAt: vnTime(-16, 8, 15),
          recordedByStaffId: 'demo-staff-staff',
        },
      });
      await tx.makeupRight.create({
        data: {
          enrollmentId: enrollments['minhthu-k11'].id,
          originalSessionId: sessions['k11-s1'].id,
          leaveRequestId: minhthuLeave.id,
          expiresAt: vnTime(-1, 15, 0),
          status: 'EXPIRED',
          revocationOrExtensionReason: 'Quá hạn 30 ngày chưa đăng ký ca học bù.',
        },
      });
      await tx.attendance.create({
        data: {
          sessionId: sessions['k11-s1'].id,
          studentId: students['thaochi'].id,
          enrollmentId: enrollments['thaochi-k11'].id,
          status: 'PRESENT',
          note: 'Nắm bài rất nhanh.',
          lockedByTeacherId: 'demo-staff-thao',
          lockedAt: vnTime(-14, 15, 5),
        },
      });
      for (const sessKey of ['k11-s2', 'k11-s3']) {
        const offset = sessKey === 'k11-s2' ? -10 : -7;
        for (const [alias, enKey] of [['minhthu', 'minhthu-k11'], ['thaochi', 'thaochi-k11']]) {
          await tx.attendance.create({
            data: {
              sessionId: sessions[sessKey].id,
              studentId: students[alias].id,
              enrollmentId: enrollments[enKey].id,
              status: 'PRESENT',
              note: sessKey === 'k11-s3' ? 'Hoàn thành biểu diễn tổng ôn cuối khóa.' : 'Giữ nhịp rất ổn định.',
              lockedByTeacherId: 'demo-staff-thao',
              lockedAt: vnTime(offset, 15, 5),
            },
          });
        }
      }
      await tx.skillAssessment.createMany({
        data: [
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-k11'].id, actualSessionId: sessions['k11-s2'].id, skillReferenceId: skillsByKey['PIANO-CB1'][0].id, practiceSegment: 'Thị tấu C Major', level: 'ACHIEVED', comment: 'Đọc trôi chảy cả hai khóa.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-10, 15, 5) },
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-k11'].id, actualSessionId: sessions['k11-s2'].id, skillReferenceId: skillsByKey['PIANO-CB1'][1].id, practiceSegment: 'Metronome 76 BPM', level: 'PRACTICING', comment: 'Hơi nhanh ở 2 ô nhịp cuối.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-10, 15, 5) },
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-k11'].id, actualSessionId: sessions['k11-s3'].id, skillReferenceId: skillsByKey['PIANO-CB1'][1].id, practiceSegment: 'Biểu diễn tổng ôn 16 ô nhịp', level: 'ACHIEVED', comment: 'Giữ vững tốc độ 76 BPM trọn bài.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-7, 15, 5) },
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-k11'].id, actualSessionId: sessions['k11-s3'].id, skillReferenceId: skillsByKey['PIANO-CB1'][2].id, practiceSegment: 'Tiểu phẩm tổng hợp Piano Cơ bản', level: 'ACHIEVED', comment: 'Hoàn thành xuất sắc cuối khóa.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-7, 15, 5) },
          { studentId: students['minhthu'].id, enrollmentId: enrollments['minhthu-k11'].id, actualSessionId: sessions['k11-s3'].id, skillReferenceId: skillsByKey['PIANO-CB1'][3].id, practiceSegment: 'Dáng ngón chuẩn cổ điển', level: 'ACHIEVED', comment: 'Dáng tay rất đẹp và chắc.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-7, 15, 5) },
          { studentId: students['thaochi'].id, enrollmentId: enrollments['thaochi-k11'].id, actualSessionId: sessions['k11-s1'].id, skillReferenceId: skillsByKey['PIANO-CB1'][0].id, practiceSegment: 'Đọc nốt Đô-Son', level: 'ACHIEVED', comment: 'Nhanh nhạy, ít nhầm nốt.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-14, 15, 5) },
          { studentId: students['thaochi'].id, enrollmentId: enrollments['thaochi-k11'].id, actualSessionId: sessions['k11-s3'].id, skillReferenceId: skillsByKey['PIANO-CB1'][1].id, practiceSegment: 'Biểu diễn tổng ôn', level: 'ACHIEVED', comment: 'Nhịp phách chắc chắn, sắc thái rõ.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-7, 15, 5) },
          { studentId: students['thaochi'].id, enrollmentId: enrollments['thaochi-k11'].id, actualSessionId: sessions['k11-s3'].id, skillReferenceId: skillsByKey['PIANO-CB1'][2].id, practiceSegment: 'Phối hợp hai tay 16 ô nhịp', level: 'ACHIEVED', comment: 'Hai tay độc lập rất mượt.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-7, 15, 5) },
          { studentId: students['thaochi'].id, enrollmentId: enrollments['thaochi-k11'].id, actualSessionId: sessions['k11-s3'].id, skillReferenceId: skillsByKey['PIANO-CB1'][3].id, practiceSegment: 'Tư thế & dáng ngón', level: 'ACHIEVED', comment: 'Đạt chuẩn tốt nghiệp cơ bản.', assessedByTeacherId: 'demo-staff-thao', assessedAt: vnTime(-7, 15, 5) },
        ],
      });

      // 10. Consultations & Waitlist
      await tx.consultationNeed.createMany({
        data: [
          {
            studentId: students['quangvinh'].id,
            subjectCode: 'DRUMS',
            desiredLevel: 'Cơ bản',
            preferredTimeSlot: 'Thứ 7 · 15:00–16:00',
            notes: 'Quan tâm lớp Trống nhóm nhỏ cho học sinh THCS.',
            status: 'CONSULTING',
          },
          {
            studentId: students['thaonhi'].id,
            subjectCode: 'VIOLIN',
            desiredLevel: 'Cơ bản',
            preferredTimeSlot: 'Chủ nhật · 09:00–10:00',
            notes: 'Phụ huynh hẹn tư vấn thử đàn Violin cuối tuần.',
            status: 'CONSULTING',
          },
          {
            studentId: students['tuananh'].id,
            subjectCode: 'PIANO',
            desiredLevel: 'Cơ bản',
            preferredTimeSlot: 'Thứ 3 & Thứ 5 · 18:00–19:00',
            notes: 'Học viên mới đến quầy hỏi học Piano cơ bản, ưu tiên lớp nhóm nhỏ.',
            status: 'CONSULTING',
          },
          {
            studentId: students['baongoc'].id,
            subjectCode: 'VIOLIN',
            desiredLevel: 'Cơ bản',
            preferredTimeSlot: 'Cuối tuần · Sáng',
            notes: 'Đã học Thanh nhạc online, muốn thử đăng ký thêm Violin.',
            status: 'CONSULTING',
          },
          {
            studentId: students['giakhang'].id,
            subjectCode: 'GUITAR',
            desiredLevel: 'Cơ bản',
            preferredTimeSlot: 'Thứ 7 · 16:00–17:00',
            notes: 'Quan tâm Guitar đệm hát sau khi học xong Trống nhập môn.',
            status: 'CONSULTING',
          },
        ],
      });
      await tx.waitlistEntry.createMany({
        data: [
          {
            studentId: students['khanhvy'].id,
            classId: classes['PN-CB1-K15'].id,
            status: 'WAITING',
          },
          {
            studentId: students['quangvinh'].id,
            classId: classes['PN-CB1-K15'].id,
            status: 'CONTACTED',
          },
          {
            studentId: students['tuananh'].id,
            classId: classes['PN-CB1-K15'].id,
            status: 'WAITING',
          },
          {
            studentId: students['minhthu'].id,
            classId: classes['TN-CB1-K04'].id,
            status: 'CONTACTED',
          },
          {
            studentId: students['phuonglinh'].id,
            classId: classes['DR-CB1-K03'].id,
            status: 'WAITING',
          },
        ],
      });

      // 11. Pending Funds (2 PENDING receipts without enrollment)
      const pfReceipt1 = await tx.receipt.create({
        data: {
          receiptCode: 'PT-2026-901',
          enrollmentId: null,
          payerName: 'Phạm Văn Dũng (PH Gia Huy)',
          amount: 2400000,
          paymentMethod: 'BANK_TRANSFER',
          bankReference: 'VCB-202611-889901',
          idempotencyKey: 'seed-pf-1',
          createdByStaffId: 'demo-staff-staff',
        },
      });
      const pf1 = await tx.pendingFund.create({
        data: {
          receiptId: pfReceipt1.id,
          studentId: students['giahuy'].id,
          originalAmount: 2400000,
          remainingBalance: 2400000,
          reason: 'Chuyển khoản nhầm trước khi xác nhận giữ chỗ lớp Violin tối thứ 5.',
          status: 'PENDING',
        },
      });
      const pfReceipt2 = await tx.receipt.create({
        data: {
          receiptCode: 'PT-2026-902',
          enrollmentId: null,
          payerName: 'Đặng Văn Hải (PH Khánh Vy)',
          amount: 2400000,
          paymentMethod: 'CASH',
          idempotencyKey: 'seed-pf-2',
          createdByStaffId: 'demo-staff-staff',
        },
      });
      await tx.pendingFund.create({
        data: {
          receiptId: pfReceipt2.id,
          studentId: students['khanhvy'].id,
          originalAmount: 2400000,
          remainingBalance: 2400000,
          reason: 'Tranh chấp chỗ cuối lớp PN-CB1-K13, giữ tiền chờ phân bổ sang K15.',
          status: 'PENDING',
        },
      });
      const pfReceipt3 = await tx.receipt.create({
        data: {
          receiptCode: 'PT-2026-903',
          enrollmentId: null,
          payerName: 'Nguyễn Văn Tùng (PH Duy Anh)',
          amount: 2500000,
          paymentMethod: 'BANK_TRANSFER',
          bankReference: 'TCB-202612-771103',
          idempotencyKey: 'seed-pf-3',
          createdByStaffId: 'demo-staff-linh',
        },
      });
      await tx.pendingFund.create({
        data: {
          receiptId: pfReceipt3.id,
          studentId: students['duyanh'].id,
          originalAmount: 2500000,
          remainingBalance: 2500000,
          reason: 'Chuyển khoản giữ chỗ sớm cho khóa Trống tiếp theo khi lớp K02 đã đầy 3/3.',
          status: 'PENDING',
        },
      });
      const pfReceipt4 = await tx.receipt.create({
        data: {
          receiptCode: 'PT-2026-904',
          enrollmentId: null,
          payerName: 'Đoàn Minh Hải (PH Hoàng Nam)',
          amount: 2600000,
          paymentMethod: 'BANK_TRANSFER',
          bankReference: 'MB-202612-552204',
          idempotencyKey: 'seed-pf-4',
          createdByStaffId: 'demo-staff-staff',
        },
      });
      await tx.pendingFund.create({
        data: {
          receiptId: pfReceipt4.id,
          studentId: students['hoangnam_hv'].id,
          originalAmount: 2600000,
          remainingBalance: 0,
          reason: 'Đã đối soát và phân bổ sang lớp phù hợp theo yêu cầu phụ huynh.',
          status: 'ALLOCATED',
        },
      });
      const pfReceipt5 = await tx.receipt.create({
        data: {
          receiptCode: 'PT-2026-905',
          enrollmentId: null,
          payerName: 'Bùi Thị Mai (PH Tuấn Anh)',
          amount: 2400000,
          paymentMethod: 'CASH',
          idempotencyKey: 'seed-pf-5',
          createdByStaffId: 'demo-staff-staff',
        },
      });
      const pf5 = await tx.pendingFund.create({
        data: {
          receiptId: pfReceipt5.id,
          studentId: students['tuananh'].id,
          originalAmount: 2400000,
          remainingBalance: 0,
          reason: 'Đã hoàn trả tiền cọc theo duyệt của Quản lý do học viên dời kế hoạch học.',
          status: 'REFUNDED',
          approvedByManagerId: 'demo-staff-manager',
        },
      });

      // 12. 12 Business Parameters (Table 2.4 Report v7)
      await tx.systemParameter.createMany({
        data: [
          { paramOrder: 1, paramKey: 'MAX_CLASS_CAPACITY', paramName: 'Sĩ số tối đa', scopeAndUnit: 'Học viên · theo loại lớp', expectedValue: 'Nhóm: 5 | Kèm 1:1: 1', shortRule: 'Không dưới sĩ số tối thiểu; không vượt sức chứa sử dụng được.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 2, paramKey: 'MIN_CLASS_CAPACITY', paramName: 'Sĩ số tối thiểu', scopeAndUnit: 'Học viên · theo loại lớp', expectedValue: 'Nhóm: 2 | Kèm 1:1: 1', shortRule: 'Từ 1 đến sĩ số tối đa; mở dưới ngưỡng cần Quản lý duyệt.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 3, paramKey: 'DEFAULT_SESSIONS_COUNT', paramName: 'Số buổi của khóa', scopeAndUnit: 'Buổi · theo chương trình', expectedValue: '24 buổi', shortRule: 'Nguyên dương; buổi thay thế không làm tăng số buổi cam kết.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 4, paramKey: 'DEFAULT_SESSION_DURATION', paramName: 'Thời lượng chuẩn một buổi', scopeAndUnit: 'Phút · theo chương trình', expectedValue: '60 phút', shortRule: 'Nguyên dương; buổi học bù có thời lượng tương đương buổi gốc.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 5, paramKey: 'ROOM_BUFFER_MINUTES', paramName: 'Khoảng đệm sử dụng phòng', scopeAndUnit: 'Phút · theo loại phòng', expectedValue: '10 phút', shortRule: 'Không âm; chừa đủ khoảng đệm giữa hai ca cùng phòng.', effectMechanism: 'OPERATIONAL_DATE' },
          { paramOrder: 6, paramKey: 'TEACHER_BUFFER_MINUTES', paramName: 'Khoảng nghỉ chuyển ca Giảng viên', scopeAndUnit: 'Phút · theo giảng viên', expectedValue: '10 phút', shortRule: 'Không âm; kiểm tra giữa hai ca dạy của cùng giảng viên.', effectMechanism: 'OPERATIONAL_DATE' },
          { paramOrder: 7, paramKey: 'CENTER_OPERATING_HOURS', paramName: 'Khung giờ hoạt động', scopeAndUnit: 'Giờ · Thứ 2 – Chủ nhật', expectedValue: '08:00–21:00', shortRule: 'Buổi học nằm trọn trong giờ mở cửa và không vào ngày nghỉ.', effectMechanism: 'OPERATIONAL_DATE' },
          { paramOrder: 8, paramKey: 'DEFAULT_FULL_TUITION', paramName: 'Học phí trọn khóa dự kiến', scopeAndUnit: 'VND / ghi danh · 24 buổi', expectedValue: 'Nhóm: 2.400.000 | 1:1: 6.000.000', shortRule: 'Thu đủ một lần trước khai giảng; lưu snapshot theo lớp.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 9, paramKey: 'MIN_LEAVE_NOTICE_HOURS', paramName: 'Thời gian báo nghỉ tối thiểu', scopeAndUnit: 'Giờ trước buổi gốc', expectedValue: '24 giờ', shortRule: 'Đủ ngưỡng tính theo thời điểm thực báo được xét quyền học bù.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 10, paramKey: 'MAKEUP_EXPIRY_DAYS', paramName: 'Thời hạn sử dụng quyền học bù', scopeAndUnit: 'Ngày từ cuối buổi gốc', expectedValue: '30 ngày', shortRule: 'Buổi học bù phải kết thúc không muộn hơn hạn sử dụng.', effectMechanism: 'COMMITMENT_SNAPSHOT' },
          { paramOrder: 11, paramKey: 'MAKEUP_EXPIRY_REMINDER_DAYS', paramName: 'Ngưỡng nhắc quyền bù sắp hết hạn', scopeAndUnit: 'Ngày trước hạn', expectedValue: '7 ngày', shortRule: 'Tự sinh việc cần xử lý cho quyền chưa xếp lịch.', effectMechanism: 'REMINDER_THRESHOLD' },
          { paramOrder: 12, paramKey: 'CONSECUTIVE_ABSENCE_THRESHOLD', paramName: 'Ngưỡng vắng liên tiếp cần liên hệ', scopeAndUnit: 'Buổi chính thức đã chốt', expectedValue: '3 buổi', shortRule: 'Sinh nhắc việc gọi phụ huynh, không tự hủy ghi danh.', effectMechanism: 'REMINDER_THRESHOLD' },
        ],
      });

      // 13. Action Tasks (4 tasks across all 4 types)
      await tx.actionTask.createMany({
        data: [
          {
            taskType: 'MAKEUP_EXPIRING_SOON',
            studentId: students['an'].id,
            referenceCode: anRight.id,
            title: 'Xếp lịch học bù cho Nguyễn Minh An (K12)',
            description: 'An có 1 quyền học bù bài T02 (đủ điều kiện báo nghỉ trước 30h), đề xuất ghép lớp PN-CB1-K14.',
            assignedStaffId: 'demo-staff-staff',
            status: 'OPEN',
            dueAt: vnTime(4, 18, 0),
          },
          {
            taskType: 'PENDING_FUND_FOLLOWUP',
            studentId: students['giahuy'].id,
            referenceCode: 'PT-2026-901',
            title: 'Đối soát khoản tiền chờ 2.400.000 ₫ · Phạm Gia Huy',
            description: 'Phụ huynh đã chuyển khoản mã VCB-202611-889901, cần phân bổ sang lớp phù hợp hoặc trình duyệt hoàn trả.',
            assignedStaffId: 'demo-staff-staff',
            status: 'OPEN',
            dueAt: vnTime(2, 17, 0),
          },
          {
            taskType: 'SCHEDULE_CHANGE_NOTIFY',
            studentId: students['baotram'].id,
            referenceCode: 'P-106',
            title: 'Theo dõi bảo trì phòng P-106 (pedal & phím số 36)',
            description: 'Phòng P-106 đang ở trạng thái bảo trì, cần giữ trống lịch tới khi hoàn tất hiệu chỉnh đàn.',
            assignedStaffId: 'demo-staff-manager',
            status: 'IN_PROGRESS',
            latestContactResult: 'Đã báo kỹ thuật viên kiểm tra trong ngày.',
            dueAt: vnTime(1, 17, 0),
          },
          {
            taskType: 'CONSECUTIVE_ABSENCE',
            studentId: students['giahuy'].id,
            referenceCode: 'HV-04',
            title: 'Liên hệ phụ huynh Phạm Gia Huy về chuyên cần',
            description: 'Nhắc lịch chuẩn bị bài tập trước buổi học kế tiếp của lớp PN-CB1-K12.',
            assignedStaffId: 'demo-staff-staff',
            status: 'OPEN',
            dueAt: vnTime(1, 19, 0),
          },
          {
            taskType: 'MAKEUP_EXPIRING_SOON',
            studentId: students['duyanh'].id,
            referenceCode: duyanhRight.id,
            title: 'Nhắc xếp học bù sắp hết hạn · Nguyễn Duy Anh (DR-CB1-K02)',
            description: 'Quyền học bù bài T02 của Duy Anh chỉ còn 4 ngày nữa là hết hạn; đề xuất ghép lớp DR-CB1-K03 buổi 2.',
            assignedStaffId: 'demo-staff-linh',
            status: 'OPEN',
            dueAt: vnTime(2, 16, 0),
          },
          {
            taskType: 'PENDING_FUND_FOLLOWUP',
            studentId: students['duyanh'].id,
            referenceCode: 'PT-2026-903',
            title: 'Theo dõi phân bổ tiền chờ 2.500.000 ₫ · Nguyễn Duy Anh',
            description: 'Đã nhận chuyển khoản giữ chỗ mã TCB-202612-771103, chờ xác nhận khung giờ cuối tuần với phụ huynh.',
            assignedStaffId: 'demo-staff-linh',
            status: 'IN_PROGRESS',
            latestContactResult: 'Đã gọi phụ huynh, hẹn phản hồi trước tối mai.',
            dueAt: vnTime(3, 18, 0),
          },
          {
            taskType: 'MAKEUP_EXPIRING_SOON',
            studentId: students['phuonglinh'].id,
            referenceCode: linhRight.id,
            title: 'Hoàn tất xếp & điểm danh bù · Vũ Phương Linh (VL-CB1-K01)',
            description: 'Đã sắp xếp buổi bù riêng T01 tại phòng P-202 và hoàn tất điểm danh Có mặt.',
            assignedStaffId: 'demo-staff-linh',
            status: 'RESOLVED',
            latestContactResult: 'Học viên đã tham dự buổi bù đầy đủ, hồ sơ tiến bộ đã cập nhật.',
            dueAt: vnTime(-3, 18, 0),
          },
          {
            taskType: 'PENDING_FUND_FOLLOWUP',
            studentId: students['tuananh'].id,
            referenceCode: 'PT-2026-905',
            title: 'Hoàn trả khoản tiền chờ 2.400.000 ₫ · Bùi Tuấn Anh',
            description: 'Quản lý đã phê duyệt hoàn tiền, kế toán quầy đã hoàn tất chứng từ.',
            assignedStaffId: 'demo-staff-staff',
            status: 'RESOLVED',
            latestContactResult: 'Đã bàn giao biên nhận hoàn tiền trực tiếp tại quầy.',
            dueAt: vnTime(-2, 17, 0),
          },
        ],
      });

      // 14. Approval Requests (4 PENDING + 3 HISTORY)
      await tx.approvalRequest.createMany({
        data: [
          {
            approvalType: 'POST_LOCK_ASSESSMENT_EDIT',
            referenceId: anSkill1.id,
            requestedById: 'demo-staff-teacher',
            reason: 'Bổ sung nhận xét chi tiết kỹ thuật uốn ngón sau khi đối chiếu lại sổ tay buổi 1.',
            beforeSnapshot: JSON.stringify({
              studentName: 'Nguyễn Minh An',
              skillName: 'Đọc nốt hai khóa Sol & Fa',
              level: 'ACHIEVED',
              comment: 'Nhận biết nốt Đô-Son khóa Sol nhanh và chính xác.',
            }),
            proposedSnapshot: JSON.stringify({
              studentName: 'Nguyễn Minh An',
              skillName: 'Đọc nốt hai khóa Sol & Fa',
              level: 'ACHIEVED',
              comment: 'Nhận biết nốt Đô-Son khóa Sol rất nhanh; đã bắt đầu đọc nốt khóa Fa ổn định.',
            }),
            status: 'PENDING',
          },
          {
            approvalType: 'PENDING_FUND_REFUND',
            referenceId: pf1.id,
            requestedById: 'demo-staff-staff',
            reason: 'Phụ huynh Phạm Gia Huy đề nghị hoàn trả khoản tiền chờ 2.400.000 ₫ vì không sắp được ca tối thứ 5.',
            beforeSnapshot: JSON.stringify({
              receiptCode: 'PT-2026-901',
              studentName: 'Phạm Gia Huy',
              remainingBalance: 2400000,
              status: 'PENDING',
            }),
            proposedSnapshot: JSON.stringify({
              receiptCode: 'PT-2026-901',
              studentName: 'Phạm Gia Huy',
              refundAmount: 2400000,
              status: 'REFUNDED',
            }),
            status: 'PENDING',
          },
          {
            approvalType: 'UNDER_MIN_CAPACITY_CLASS',
            referenceId: classes['GT-CB1-K05'].id,
            requestedById: 'demo-staff-staff',
            reason: 'Xin duyệt khai giảng sớm lớp Guitar GT-CB1-K05 khi đã đủ 2 học viên đăng ký trước.',
            beforeSnapshot: JSON.stringify({ classCode: 'GT-CB1-K05', enrolledCount: 2, minCapacity: 2, status: 'ENROLLING' }),
            proposedSnapshot: JSON.stringify({ classCode: 'GT-CB1-K05', status: 'ONGOING' }),
            status: 'PENDING',
          },
          {
            approvalType: 'LATE_LEAVE_MAKEUP_EXCEPTION',
            referenceId: giakhangLeave.id,
            requestedById: 'demo-staff-linh',
            reason: 'Học viên Lê Gia Khang báo nghỉ muộn trước 6 giờ do sốt đột xuất, phụ huynh gửi kèm giấy khám bệnh.',
            beforeSnapshot: JSON.stringify({
              studentName: 'Lê Gia Khang',
              classCode: 'DR-CB1-K02',
              noticeHours: 6,
              eligible: false,
            }),
            proposedSnapshot: JSON.stringify({
              studentName: 'Lê Gia Khang',
              classCode: 'DR-CB1-K02',
              grantMakeupRight: true,
              expiryDays: 30,
            }),
            status: 'PENDING',
          },
          {
            approvalType: 'PENDING_FUND_REFUND',
            referenceId: pf5.id,
            requestedById: 'demo-staff-staff',
            reviewedById: 'demo-staff-manager',
            reason: 'Phụ huynh Bùi Tuấn Anh đề nghị hoàn trả cọc do bận lịch ôn thi học kỳ.',
            beforeSnapshot: JSON.stringify({
              receiptCode: 'PT-2026-905',
              studentName: 'Bùi Tuấn Anh',
              remainingBalance: 2400000,
              status: 'PENDING',
            }),
            proposedSnapshot: JSON.stringify({
              receiptCode: 'PT-2026-905',
              studentName: 'Bùi Tuấn Anh',
              refundAmount: 2400000,
              status: 'REFUNDED',
            }),
            status: 'APPROVED',
            reviewerNote: 'Đã xác nhận biên bản đối soát tại quầy.',
            reviewedAt: vnTime(-2, 11, 30),
          },
          {
            approvalType: 'MAKEUP_EXPIRY_EXTENSION',
            referenceId: linhRight.id,
            requestedById: 'demo-staff-linh',
            reviewedById: 'demo-staff-manager',
            reason: 'Gia hạn thêm 5 ngày để Vũ Phương Linh kịp tham dự buổi bù riêng cùng cô Mai Anh.',
            beforeSnapshot: JSON.stringify({
              studentName: 'Vũ Phương Linh',
              classCode: 'VL-CB1-K01',
              status: 'PENDING_SLOT',
            }),
            proposedSnapshot: JSON.stringify({
              studentName: 'Vũ Phương Linh',
              classCode: 'VL-CB1-K01',
              extensionDays: 5,
            }),
            status: 'APPROVED',
            reviewerNote: 'Đồng ý gia hạn theo lịch trống phòng P-202.',
            reviewedAt: vnTime(-5, 9, 45),
          },
          {
            approvalType: 'UNDER_MIN_CAPACITY_CLASS',
            referenceId: classes['VL-CB1-K02'].id,
            requestedById: 'demo-staff-linh',
            reviewedById: 'demo-staff-manager',
            reason: 'Xin mở sớm lớp Violin K02 với 1 học viên đăng ký trước.',
            beforeSnapshot: JSON.stringify({ classCode: 'VL-CB1-K02', enrolledCount: 1, minCapacity: 2, status: 'ENROLLING' }),
            proposedSnapshot: JSON.stringify({ classCode: 'VL-CB1-K02', status: 'ONGOING' }),
            status: 'REJECTED',
            reviewerNote: 'Chờ đủ tối thiểu 2 học viên để đảm bảo hiệu quả lớp nhóm.',
            reviewedAt: vnTime(-3, 16, 10),
          },
        ],
      });

      // 15. Initial Audit Logs (14 entries spanning -14d to -1h)
      await tx.auditLog.createMany({
        data: [
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'SEED_INITIALIZE',
            entityType: 'SYSTEM',
            entityId: 'harmony-full-v2',
            summary: 'Khởi tạo dữ liệu mẫu Harmony (8 phòng, 5 bộ môn, 13 lớp, 20 học viên, 12 tham số).',
            createdAt: vnTime(-14, 8, 0),
          },
          {
            actorName: 'Lê Thanh Thảo',
            actorRole: 'TEACHER',
            action: 'LOCK_SESSION',
            entityType: 'ClassSession',
            entityId: sessions['k11-s3'].id,
            summary: 'Hoàn tất buổi tổng ôn cuối khóa lớp PN-CB1-K11 tại phòng P-302.',
            createdAt: vnTime(-7, 15, 10),
          },
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'UPDATE_ROOM_MAINTENANCE',
            entityType: 'Room',
            entityId: rooms['P-106'].id,
            summary: 'Chuyển phòng P-106 sang trạng thái Bảo trì để kiểm tra pedal và phím số 36.',
            createdAt: vnTime(-6, 9, 15),
          },
          {
            actorName: 'Lê Thu Hà',
            actorRole: 'ACADEMIC_STAFF',
            action: 'CREATE_CLASS',
            entityType: 'CourseClass',
            entityId: classes['TN-CB1-K04'].id,
            summary: 'Mở lớp Thanh nhạc nền tảng K04 trực tuyến qua Google Meet (GV Lê Thanh Thảo).',
            createdAt: vnTime(-5, 10, 0),
          },
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'APPROVAL_APPROVED',
            entityType: 'ApprovalRequest',
            entityId: linhRight.id,
            summary: 'Phê duyệt gia hạn quyền học bù 5 ngày cho học viên Vũ Phương Linh (VL-CB1-K01).',
            createdAt: vnTime(-5, 9, 45),
          },
          {
            actorName: 'Nguyễn Ngọc Linh',
            actorRole: 'ACADEMIC_STAFF',
            action: 'CONFIRM_MAKEUP_BOOKING',
            entityType: 'MakeupBooking',
            entityId: linhBooking.id,
            summary: 'Xếp lịch bù riêng bài T01 cho Vũ Phương Linh tại phòng P-202.',
            createdAt: vnTime(-5, 10, 5),
          },
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'UPDATE_ROOM_EQUIPMENT',
            entityType: 'RoomEquipment',
            entityId: rooms['P-102'].id,
            summary: 'Cập nhật số đàn tốt phòng P-102 còn 4/5 (1 đàn chờ thay dây pedal).',
            createdAt: vnTime(-4, 8, 30),
          },
          {
            actorName: 'Phạm Mai Anh',
            actorRole: 'TEACHER',
            action: 'LOCK_SESSION',
            entityType: 'ClassSession',
            entityId: sessions['vl1-makeup-past'].id,
            summary: 'Chốt điểm danh buổi học bù riêng VL-CB1-K01; quyền bù Vũ Phương Linh chuyển USED.',
            createdAt: vnTime(-4, 11, 5),
          },
          {
            actorName: 'Nguyễn Hoàng Nam',
            actorRole: 'TEACHER',
            action: 'LOCK_SESSION',
            entityType: 'ClassSession',
            entityId: sessions['k12-s2'].id,
            summary: 'Chốt điểm danh buổi 2 lớp PN-CB1-K12; cấp quyền học bù hợp lệ cho Nguyễn Minh An.',
            createdAt: vnTime(-3, 19, 5),
          },
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'APPROVAL_REJECTED',
            entityType: 'ApprovalRequest',
            entityId: classes['VL-CB1-K02'].id,
            summary: 'Từ chối mở sớm lớp Violin K02 khi mới có 1 học viên đăng ký trước.',
            createdAt: vnTime(-3, 16, 10),
          },
          {
            actorName: 'Lê Thu Hà',
            actorRole: 'ACADEMIC_STAFF',
            action: 'ALLOCATE_PENDING_FUND',
            entityType: 'PendingFund',
            entityId: pfReceipt4.id,
            summary: 'Phân bổ khoản tiền chờ PT-2026-904 (2.600.000 ₫) của Đoàn Hoàng Nam.',
            createdAt: vnTime(-2, 14, 20),
          },
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'APPROVAL_APPROVED',
            entityType: 'ApprovalRequest',
            entityId: pf5.id,
            summary: 'Duyệt hoàn trả khoản tiền chờ PT-2026-905 (2.400.000 ₫) cho Bùi Tuấn Anh.',
            createdAt: vnTime(-2, 11, 30),
          },
          {
            actorName: 'Lê Thu Hà',
            actorRole: 'ACADEMIC_STAFF',
            action: 'PROVISION_STUDENT_ACCOUNT',
            entityType: 'Account',
            entityId: students['minhthu'].id,
            summary: 'Cấp tài khoản Cổng Học viên cho Trần Minh Thư (minhthu@harmony.test).',
            createdAt: vnTime(-1, 16, 0),
          },
          {
            actorName: 'Đỗ Quốc Hưng',
            actorRole: 'TEACHER',
            action: 'LOCK_SESSION',
            entityType: 'ClassSession',
            entityId: sessions['dr2-s2'].id,
            summary: 'Chốt điểm danh buổi 2 lớp DR-CB1-K02; cấp quyền bù sắp hết hạn cho Nguyễn Duy Anh.',
            createdAt: vnTime(-1, 19, 5),
          },
        ],
      });

      await tx.seedRun.create({ data: { name: fixture } });
    },
    { timeout: 30000 },
  );
  console.log('Full Harmony demo dataset ready.');
}

seed()
  .catch((error) => {
    console.error(
      error instanceof Error && error.constructor === Error
        ? error.message
        : 'Demo initialization failed. Check database availability and migrations.',
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
