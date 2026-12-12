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
        startTime: vnTime(0, 17, 30),
        endTime: vnTime(0, 18, 30),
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

      // 8. Enrollments & Receipts
      const enrollments = {};
      let enrollIdx = 1;
      const createEnrollmentWithReceipt = async (key, studentAlias, classCode, fee, method, bankRef = null) => {
        const idx = enrollIdx++;
        const codeNum = String(idx).padStart(2, '0');
        const st = students[studentAlias];
        const cls = classes[classCode];
        const en = await tx.enrollment.create({
          data: {
            enrollmentCode: `GD-2026-${codeNum}`,
            studentId: st.id,
            classId: cls.id,
            status: 'ACTIVE',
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
        ],
      });

      // 14. Approval Requests (3 PENDING)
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
        ],
      });

      // 15. Initial Audit Logs
      await tx.auditLog.createMany({
        data: [
          {
            actorName: 'Trần Quốc Bảo',
            actorRole: 'MANAGER',
            action: 'SEED_INITIALIZE',
            entityType: 'SYSTEM',
            entityId: 'harmony-full-v2',
            summary: 'Khởi tạo dữ liệu chuẩn trung tâm âm nhạc Harmony (6 phòng, 5 bộ môn, 12 tham số).',
          },
          {
            actorName: 'Nguyễn Hoàng Nam',
            actorRole: 'TEACHER',
            action: 'LOCK_SESSION',
            entityType: 'ClassSession',
            entityId: sessions['k12-s2'].id,
            summary: 'Chốt điểm danh buổi 2 lớp PN-CB1-K12; cấp quyền học bù hợp lệ cho Nguyễn Minh An.',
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
