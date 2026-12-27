import type { Text } from "./text.ts";

/** Den Air's facts, all from the owner. Keep them the same as the Google listing. */
export const SHOP = {
  origin: "https://denair.formulal.cc",
  name: ["เด่นแอร์ เซอร์วิส", "Den Air Service"] as Text,
  /** The only number (owner, 27 Dec 2026). */
  /** the shop opened in January 1998; the 40 years are the owner's father's time in the trade (27 Dec 2026) */
  founded: "1998-01",
  phone: "061 939 6144",
  tel: "+66619396144",
  /** Every day (owner, 27 Dec 2026: "everyday on 8:30-17:00"). */
  opens: "08:30",
  closes: "17:00",
  line: "https://lin.ee/8lbFMz0",
  facebook: "https://www.facebook.com/profile.php?id=100063697504009",
  map: "https://maps.google.com/?cid=2977899125166133170",
  street: [
    "88 หมู่ 7 ถ.สุรินทร์-ช่องจอม ต.กังแอน",
    "88 Moo 7, Surin-Chongchom Rd, Kang Aen",
  ] as Text,
  district: ["ปราสาท", "Prasat"] as Text,
  province: ["สุรินทร์", "Surin"] as Text,
  postalCode: "32140",
  brands: ["DENSO", "COOL GEAR", "Hi-Kool"],
};

export const SERVICES: Text[] = [
  ["ซ่อมแอร์รถยนต์", "Car air-con repair"],
  ["เติมน้ำยาแอร์", "Air-con gas refill"],
  ["ล้างตู้แอร์", "Evaporator cleaning"],
  ["ติดฟิล์มรถยนต์", "Car window film"],
];

export interface Question {
  q: Text;
  /** paragraphs; a list is its own entry */
  a: (Text | { list: Text[] })[];
}

/** Answers come from the owner's own words in the AirPlus FAQ and this thread. No prices (owner). */
export const QUESTIONS: Question[] = [
  {
    q: ["แอร์รถไม่เย็น เกิดจากอะไร?", "Why is my car air-con not cold?"],
    a: [
      ["สาเหตุที่พบบ่อย", "The common causes are:"],
      {
        list: [
          ["อะไหล่รั่ว จนน้ำยาแอร์เหลือไม่พอ", "A leaking part, so there is not enough gas"],
          ["น้ำมันคอมแอร์เสื่อมสภาพและตัน", "Old compressor oil blocking the system"],
          ["คอมแอร์หรือคลัตช์ไม่ทำงาน", "A compressor or clutch that is not working"],
          ["พัดลมระบายความร้อนไม่หมุน", "A cooling fan that is not turning"],
          ["ฟิวส์ รีเลย์ หรือสายพานมีปัญหา", "A problem with a fuse, relay or belt"],
        ],
      },
      [
        "อาการเดียวกันเกิดได้จากหลายสาเหตุ ให้ช่างตรวจเช็คก่อนเปลี่ยนอะไหล่",
        "One symptom can have many causes, so have it checked before changing parts.",
      ],
    ],
  },
  {
    q: ["ตรวจเช็คแอร์ฟรีไหม ค่าซ่อมเท่าไหร่?", "Is the check free? How much is a repair?"],
    a: [
      [
        "ตรวจเช็คฟรีก่อนซ่อม ส่วนค่าซ่อมขึ้นอยู่กับรุ่นรถและอาการ โทร 061 939 6144 หรือทัก LINE แจ้งรุ่นรถ ปี และอาการได้เลย",
        "The check before repair is free. The repair price depends on your car model and the problem. Call 061 939 6144 or message us on LINE with your car model, year and problem.",
      ],
    ],
  },
  {
    q: ["เติมน้ำยาแอร์อย่างเดียวพอไหม?", "Is a gas refill enough?"],
    a: [
      [
        "ระบบแอร์เป็นระบบปิด ถ้าน้ำยาพร่อง แปลว่ามีรอยรั่ว ควรหารอยรั่วและแก้ก่อนเติม ไม่อย่างนั้นอีกไม่นานจะกลับมาไม่เย็นเหมือนเดิม",
        "The air-con is a closed system, so low gas means there is a leak. Find and fix the leak first, or it will soon stop cooling again.",
      ],
      [
        "กำลังหาร้านเติมน้ำยาแอร์รถยนต์ ใกล้ฉัน แถวปราสาท เข้ามาให้ช่างตรวจเช็คฟรีก่อนได้",
        "Looking for a car air-con gas refill near Prasat? Come in for a free check first.",
      ],
    ],
  },
  {
    q: ["ควรล้างตู้แอร์เมื่อไหร่?", "When should the evaporator be cleaned?"],
    a: [
      [
        "เมื่อแอร์มีกลิ่นอับ หรือลมแอร์อ่อนลง และควรเช็คระบบแอร์อย่างน้อยปีละครั้ง",
        "When the air smells musty or the airflow gets weak. Have the whole system checked at least once a year.",
      ],
    ],
  },
  {
    q: ["มีร้านติดฟิล์มรถยนต์ใกล้ฉันไหม?", "Do you fit car window film?"],
    a: [
      [
        "มี เด่นแอร์ เซอร์วิส รับติดฟิล์มรถยนต์ที่ปราสาท สุรินทร์ และเป็นตัวแทนจำหน่ายฟิล์มกรองแสง Hi-Kool",
        "Yes. Den Air Service fits car window film in Prasat, Surin, and is an authorized dealer of Hi-Kool film.",
      ],
    ],
  },
  {
    q: ["เป็นร้านซ่อมแอร์เดนโซ่ไหม?", "Do you repair DENSO air-con?"],
    a: [
      [
        "ใช่ เด่นแอร์ เซอร์วิส เป็นตัวแทนจำหน่ายอะไหล่แอร์ DENSO และ COOL GEAR ทีมช่างได้รับการเทรนจาก DENSO โดยตรงทุกปี",
        "Yes. Den Air Service is an authorized dealer of DENSO and COOL GEAR air-con parts, and our technicians are trained directly by DENSO every year.",
      ],
    ],
  },
  {
    q: ["ซ่อมรถอะไรได้บ้าง?", "Which vehicles do you repair?"],
    a: [
      [
        "ซ่อมได้ทุกคันที่มีแอร์ ทั้งรถบ้าน รถสิบล้อ แม็คโคร รถตัก และรถเกรด ยกเว้นรถบัสและรถทัวร์",
        "Any vehicle with air-con: cars, ten-wheel trucks, excavators, loaders and graders. We do not repair buses or coaches.",
      ],
    ],
  },
  {
    q: ["ร้านอยู่ที่ไหน เปิดกี่โมง?", "Where are you and when are you open?"],
    a: [
      [
        "เด่นแอร์ เซอร์วิส อยู่ที่ 88 หมู่ 7 ถ.สุรินทร์-ช่องจอม ต.กังแอน อ.ปราสาท จ.สุรินทร์ 32140 เปิดทุกวัน 8:30–17:00 น. ร้านเป็นตัวแทนจำหน่าย DENSO, COOL GEAR และ Hi-Kool",
        "Den Air Service is at 88 Moo 7, Surin-Chongchom Rd, Kang Aen, Prasat, Surin 32140. We are open every day, 8:30–17:00. We are an authorized dealer of DENSO, COOL GEAR and Hi-Kool.",
      ],
      [
        "กำลังหาร้านแอร์รถยนต์ใกล้ฉัน หรือที่ซ่อมแอร์รถยนต์ใกล้ฉัน แถวปราสาท แวะมาได้เลย",
        "Looking for a car air-con shop or repair near Prasat? Come and see us.",
      ],
    ],
  },
];
