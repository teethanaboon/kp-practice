/* ค่าคงที่ทั้งหมดของแอป แก้ที่นี่ที่เดียว (ดู docs/SPEC.md หัวข้อ 2) */
window.App = window.App || {};

App.CONFIG = {
  examDurationMin: 180,
  // จำนวนข้อ 50/25/25 และเกณฑ์ผ่าน ตามตารางหลักสูตรการสอบ ก.พ. 2570 ที่ Tee ส่งมา (21 ธ.ค. 2569)
  // คิดวิเคราะห์ ผ่าน 60% (ปวช./ปวส./ปวท./ป.ตรี) 65% (ป.โท) · อังกฤษ 50% ทุกวุฒิ · กฎหมาย 60% ทุกวุฒิ
  subjects: [
    { id: "analytical", name: "ความสามารถในการคิดวิเคราะห์", short: "คิดวิเคราะห์", fullScore: 100, questions: 50,
      passPct: { below_bachelor: 60, bachelor: 60, master: 65 } },
    { id: "english", name: "ภาษาอังกฤษ", short: "อังกฤษ", fullScore: 50, questions: 25,
      passPct: { below_bachelor: 50, bachelor: 50, master: 50 } },
    { id: "good_civil_servant", name: "ความรู้และลักษณะการเป็นข้าราชการที่ดี", short: "ข้าราชการที่ดี", fullScore: 50, questions: 25,
      passPct: { below_bachelor: 60, bachelor: 60, master: 60 } }
  ],
  levels: [
    { id: "below_bachelor", name: "ปวช. / ปวส. / ปวท." },
    { id: "bachelor", name: "ปริญญาตรี" },
    { id: "master", name: "ปริญญาโท" }
  ],
  examDates: [
    { label: "สอบรอบกระดาษ (Paper & Pencil) 2570", date: "2027-07-25" }
  ],
  // ค่าเริ่มต้นของการนับถอยหลัง (ผู้ใช้แก้รอบ/วันสอบได้ที่หน้าแรก)
  examTypes: [
    { id: "paper", name: "รอบกระดาษ (Paper & Pencil)" },
    { id: "e-exam", name: "รอบ e-Exam (สอบด้วยคอมพิวเตอร์)" }
  ],
  /* กำหนดการตามประกาศ ก.พ. 2570 (00_ประกาศรับสมัคร/สรุปประกาศ_2570.md)
     วันสอบ e-Exam แยกตามวุฒิ: ต่ำกว่า ป.ตรี = รอบ 1, 6 · ป.ตรี/ป.โท = รอบ 2–5, 7–10, 11–15 */
  examSchedule: {
    "e-exam": {
      register: { from: "2027-01-06", to: "2027-01-26" },
      rounds: {
        below_bachelor: [
          { label: "รอบที่ 1", from: "2027-03-26", to: "2027-03-26" },
          { label: "รอบที่ 6", from: "2027-04-23", to: "2027-04-23" }
        ],
        bachelor: [
          { label: "รอบที่ 2–5", from: "2027-03-27", to: "2027-03-28" },
          { label: "รอบที่ 7–10", from: "2027-04-24", to: "2027-04-25" },
          { label: "รอบที่ 11–15", from: "2027-05-28", to: "2027-05-30" }
        ]
      }
    },
    paper: {
      register: { from: "2027-01-13", to: "2027-02-02" },
      rounds: { all: [{ label: "", from: "2027-07-25", to: "2027-07-25" }] }
    }
  },
  // (เดิม) สัดส่วนกลุ่มหัวข้อคิดวิเคราะห์ — ใช้เฉพาะเมื่อไม่มี blueprint
  analyticalGroups: { quantitative: 0.4, verbal: 0.3, abstract: 0.3 },
  /* ผังข้อสอบ ก.พ. 2570 (Tee ส่งตารางหลักสูตรมา 21 ธ.ค. 2569) ใช้จัดชุดสอบเสมือนจริงทุกชุด
     แต่ละหมวด: topics = หัวข้อในคลังที่นับเป็นหมวดนี้, passage = short/long (บทความสั้น/ยาว),
     re = จับจากคำในโจทย์ (ตรวจก่อนหมวดอื่น) — หมวดไหนคลังไม่พอ จะเติมจากข้ออื่นในวิชาเดียวกัน */
  blueprint: [
    { subject: "analytical", section: "คณิตศาสตร์", id: "series", name: "อนุกรม", n: 5, topics: ["number_series"] },
    { subject: "analytical", section: "คณิตศาสตร์", id: "math", name: "คณิตศาสตร์ทั่วไป", n: 4, topics: ["math_word", "percent_ratio", "probability_counting"] },
    { subject: "analytical", section: "คณิตศาสตร์", id: "operate", name: "โอเปอร์เรต (Operate)", n: 1, topics: ["operation"] },
    { subject: "analytical", section: "คณิตศาสตร์", id: "table", name: "ตาราง", n: 5, topics: ["table_chart"] },
    { subject: "analytical", section: "คณิตศาสตร์", id: "analogy", name: "อุปมาอุปไมย", n: 5, topics: ["analogy"] },
    { subject: "analytical", section: "คณิตศาสตร์", id: "symbolic", name: "เงื่อนไขสัญลักษณ์", n: 10, topics: ["symbolic_conditions"] },
    { subject: "analytical", section: "คณิตศาสตร์", id: "logic", name: "เงื่อนไขภาษา", n: 5, topics: ["logic_conditions"] },
    { subject: "analytical", section: "ภาษาไทย", id: "th_sentence", name: "ประโยคสนทนา/การใช้ภาษา", n: 5, topics: ["thai_usage"] },
    { subject: "analytical", section: "ภาษาไทย", id: "th_short", name: "บทความสั้น", n: 5, topics: ["reading_comprehension"], passage: "short" },
    { subject: "analytical", section: "ภาษาไทย", id: "th_long", name: "บทความยาว", n: 5, topics: ["reading_comprehension"], passage: "long" },
    { subject: "english", id: "en_conv", name: "ประโยคสนทนา", n: 5, topics: ["conversation"] },
    { subject: "english", id: "en_vocab", name: "คำศัพท์สำนวน", n: 5, topics: ["vocabulary"] },
    { subject: "english", id: "en_grammar", name: "โครงสร้างประโยค", n: 5, topics: ["grammar", "error_identification"] },
    { subject: "english", id: "en_reading", name: "อ่านและทำความเข้าใจเนื้อเรื่อง", n: 10, topics: ["reading"] },
    { subject: "good_civil_servant", id: "law_criminal", name: "ประมวลกฎหมายอาญา (ความผิดต่อตำแหน่งหน้าที่ราชการ)", n: 2, topics: ["other_law"] },
    { subject: "good_civil_servant", id: "law_admin", name: "พ.ร.บ. ระเบียบบริหารราชการแผ่นดิน 2534", n: 6, topics: ["state_admin_act"] },
    { subject: "good_civil_servant", id: "law_governance", name: "พ.ร.ฎ. บริหารกิจการบ้านเมืองที่ดี 2546", n: 6, topics: ["good_governance_decree"] },
    { subject: "good_civil_servant", id: "law_procedure", name: "พ.ร.บ. วิธีปฏิบัติราชการทางปกครอง 2539", n: 6, topics: ["admin_procedure_act"] },
    { subject: "good_civil_servant", id: "law_tort", name: "พ.ร.บ. ความรับผิดทางละเมิดของเจ้าหน้าที่ 2539", n: 2, topics: ["tort_liability_act"] },
    { subject: "good_civil_servant", id: "law_ethics", name: "พ.ร.บ. มาตรฐานทางจริยธรรม 2562", n: 3, topics: ["ethics_standards_act"] }
  ],
  longPassageChars: 600,        // บทความยาวตั้งแต่กี่ตัวอักษร (ต่ำกว่านี้/ไม่มีบทความแยก = บทความสั้น)
  realRecallWeight: 3,          // ให้น้ำหนักข้อสอบจริงมากกว่าคลังรุ่นเก่า
  avoidRecentAttempts: 3,       // เลี่ยงข้อที่อยู่ใน n ชุดสอบล่าสุดถ้าคลังพอ
  avoidRecentPractice: 10,      // และเลี่ยงรองลงมา: ข้อที่เพิ่งทำในโหมดอื่น n ครั้งล่าสุด
  targetSecPerQuestion: 108,    // 1.8 นาที/ข้อ
  mockMinChoices: 4,            // สนามจริงมี 4 ตัวเลือก ข้อที่มีน้อยกว่านี้ (จริง/เท็จ ฯลฯ) ใช้เฉพาะโหมดฝึก
  excludeFromMockFlags: ["source_error", "incomplete_choices", "needs_image"],
  storagePrefix: "ocsc-mock:v1:"
};

App.TOPICS = {
  analytical: [
    { id: "number_series", name: "อนุกรมตัวเลข", group: "quantitative" },
    { id: "math_word", name: "โจทย์คณิตศาสตร์ทั่วไป", group: "quantitative" },
    { id: "percent_ratio", name: "ร้อยละ อัตราส่วน กำไรขาดทุน", group: "quantitative" },
    { id: "data_sufficiency", name: "ความเพียงพอของข้อมูล", group: "quantitative" },
    { id: "table_chart", name: "ตาราง กราฟ การวิเคราะห์ข้อมูล", group: "quantitative" },
    { id: "probability_counting", name: "ความน่าจะเป็น การนับ", group: "quantitative" },
    { id: "operation", name: "โอเปอเรชัน", group: "abstract" },
    { id: "symbolic_conditions", name: "เงื่อนไขสัญลักษณ์", group: "abstract" },
    { id: "logic_conditions", name: "เงื่อนไขทางภาษา/ตรรกะ", group: "abstract" },
    { id: "figure_series", name: "อนุกรมรูปภาพ มิติสัมพันธ์", group: "abstract" },
    { id: "analogy", name: "อุปมาอุปไมย", group: "verbal" },
    { id: "reading_comprehension", name: "การอ่านจับใจความ", group: "verbal" },
    { id: "thai_usage", name: "การใช้ภาษาไทย", group: "verbal" }
  ],
  english: [
    { id: "vocabulary", name: "คำศัพท์" },
    { id: "grammar", name: "โครงสร้างประโยค" },
    { id: "conversation", name: "บทสนทนา สำนวน" },
    { id: "reading", name: "การอ่าน" },
    { id: "error_identification", name: "หาที่ผิด" }
  ],
  good_civil_servant: [
    { id: "state_admin_act", name: "พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน" },
    { id: "good_governance_decree", name: "พ.ร.ฎ.บริหารกิจการบ้านเมืองที่ดี" },
    { id: "admin_procedure_act", name: "พ.ร.บ.วิธีปฏิบัติราชการทางปกครอง" },
    { id: "tort_liability_act", name: "พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่" },
    { id: "ethics_standards_act", name: "พ.ร.บ.มาตรฐานทางจริยธรรม" },
    { id: "civil_servant_conduct", name: "การเป็นข้าราชการที่ดี" },
    { id: "other_law", name: "ประมวลกฎหมายอาญา (ความผิดต่อตำแหน่งหน้าที่)" }
  ]
};

App.ORIGIN_LABELS = {
  source: "เฉลยจากต้นทาง",
  source_unmarked: "เฉลยจากวิธีทำของต้นทาง (ต้นทางไม่ได้วงตัวเลือก)",
  claude: "เฉลยที่ Claude คิดเอง ยังไม่ยืนยัน",
  user: "เฉลยแก้ตามที่ผู้ใช้แจ้ง",
  none: "ไม่มีเฉลย"
};
App.CONFIDENCE_LABELS = { high: "สูง", medium: "กลาง", low: "ต่ำ" };
App.FLAG_LABELS = {
  source_error: "โจทย์/ตัวเลือกในต้นฉบับผิด",
  incomplete_choices: "ตัวเลือกไม่ครบ",
  answer_disputed: "เฉลยต้นทางอาจผิด",
  source_uncertain: "ต้นทางไม่แน่ใจเฉลย",
  uncertain_transcription: "อ่านจากรูปไม่ชัด อาจพิมพ์ผิด",
  needs_image: "โจทย์ต้องใช้รูป (ยังไม่มีรูป)",
  topic_uncertain: "จัดหัวข้อไม่แน่ใจ",
  rewritten_by_source: "ต้นทางเขียนตัวเลือกใหม่",
  claude_choices: "ตัวเลือกลวง Claude แต่ง",
  claude_written: "Claude แต่งจากตัวบท ไม่ใช่ข้อสอบจริง"
};
