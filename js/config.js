/* ค่าคงที่ทั้งหมดของแอป แก้ที่นี่ที่เดียว (ดู docs/SPEC.md หัวข้อ 2) */
window.App = window.App || {};

App.CONFIG = {
  examDurationMin: 180,
  // จำนวนข้อ 50/25/25 มาจากเว็บติวสอบ ไม่ได้ระบุในประกาศ ก.พ. 2570
  subjects: [
    { id: "analytical", name: "ความสามารถในการคิดวิเคราะห์", short: "คิดวิเคราะห์", fullScore: 100, questions: 50,
      passPct: { below_bachelor: 60, bachelor: 60, master: 65 } },
    { id: "english", name: "ภาษาอังกฤษ", short: "อังกฤษ", fullScore: 50, questions: 25,
      passPct: { below_bachelor: 50, bachelor: 50, master: 50 } },
    { id: "good_civil_servant", name: "ความรู้และลักษณะการเป็นข้าราชการที่ดี", short: "ข้าราชการที่ดี", fullScore: 50, questions: 25,
      passPct: { below_bachelor: 60, bachelor: 60, master: 60 } }
  ],
  levels: [
    { id: "below_bachelor", name: "ต่ำกว่าปริญญาตรี" },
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
  // สัดส่วนหัวข้อวิชาคิดวิเคราะห์ในชุดสอบเสมือนจริง
  analyticalGroups: { quantitative: 0.4, verbal: 0.3, abstract: 0.3 },
  realRecallWeight: 3,          // ให้น้ำหนักข้อสอบจริงมากกว่าคลังรุ่นเก่า
  avoidRecentAttempts: 3,       // เลี่ยงข้อที่อยู่ใน n ชุดสอบล่าสุดถ้าคลังพอ
  targetSecPerQuestion: 108,    // 1.8 นาที/ข้อ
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
    { id: "other_law", name: "กฎหมายอื่น ๆ" }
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
  rewritten_by_source: "ต้นทางเขียนตัวเลือกใหม่"
};
