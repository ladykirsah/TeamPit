import type { Text } from "./text.ts";

export interface Job {
  /** the last part of the address: /works/<slug>/ and the picture works/<slug>.webp */
  slug: string;
  title: Text;
  car: string;
  story: Text;
  done: Text[];
}

/** The owner's own posts (PDF "DEN AIR - Air Post V2", 27 Dec 2026), in the order they gave. */
export const JOBS: Job[] = [
  {
    slug: "toyota-avanza-compressor-clutch",
    title: ["ชุดหน้าเสื่อม", "Worn compressor clutch"],
    car: "Toyota Avanza",
    story: [
      "ชุดหน้าเสื่อมสภาพตามอายุการใช้งาน ใช้มาเรื่อยๆ จนคอคอมเกือบจะสึก ลูกค้าเลือก Denso แท้ มีฟิวส์ตัดไฟ",
      "The clutch wore out with age and had almost started to damage the compressor shaft. The customer chose a genuine Denso part with a built-in safety fuse.",
    ],
    done: [["ชุดหน้าคลัช", "Compressor clutch"]],
  },
  {
    slug: "toyota-fortuner-2005-rear-blower",
    title: ["แอร์หลังลมไม่ออก", "No air from the rear vents"],
    car: "Toyota Fortuner 2005",
    story: [
      "ลมแอร์หลังไม่ออก เป็นอาการหลักเวลามอเตอร์โบลเวอร์มีปัญหา คุณลูกค้าแจ้งเปลี่ยนได้เลย 30 นาทีเท่านั้น เสร็จเร็วจนลูกค้างง",
      "No air from the rear vents is the main sign of a bad blower motor. The customer said go ahead, and we finished in just 30 minutes, faster than they expected.",
    ],
    done: [["มอเตอร์โบลเวอร์ แอร์หลัง", "Rear blower motor"]],
  },
  {
    slug: "toyota-vigo-2004-evaporator-leak",
    title: ["ตู้แอร์รั่ว เติมน้ำยาได้เดือนเดียว", "Gas gone after one month"],
    car: "Toyota Vigo 2004",
    story: [
      "ลูกค้ามาเติมน้ำยาได้เดือนเดียว แอร์ไม่เย็น ตอนมาซ่อมขนมอเตอร์ไซค์มาด้วย ทิ้งรถไว้แล้วแง้นกลับไปนอนรอที่บ้าน",
      "The air-con stopped cooling only one month after a gas refill. The customer brought a motorbike along, left the truck with us and rode home to wait.",
    ],
    done: [
      ["ตู้แอร์", "Evaporator"],
      ["ฟิลเตอร์กรองแอร์", "Cabin air filter"],
      ["ดรายเออร์", "Receiver drier"],
      ["วาล์ว", "Expansion valve"],
      ["โอริง", "O-rings"],
      ["เช็ครั่ว", "Leak test"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
      ["เติมน้ำมันคอม", "Compressor oil topped up"],
      ["แว็คคั่มเติมน้ำยาแอร์", "System vacuumed and gas refilled"],
    ],
  },
  {
    slug: "toyota-vigo-rat-damage",
    title: ["หนูเข้ารถและแทะเปลือกตู้", "Rats chewed the air-con case"],
    car: "Toyota Vigo",
    story: [
      "คุณลูกค้าต้องการถอดล้างตู้แอร์พร้อมเช็ครั่ว ทำให้พบร่องรอยหนูเข้ารถ เพราะเปลือกตู้แอร์และฟองน้ำถูกแทะ เนื่องจากตู้แอร์ไม่รั่ว จึงเปลี่ยนอะไหล่อื่นๆ ตามระยะ",
      "The customer wanted the evaporator cleaned and leak tested. We found that rats had been inside and chewed the case and foam. The evaporator was not leaking, so we only changed the other parts that were due.",
    ],
    done: [
      ["ตะแกรงกันหนู", "Rat guard"],
      ["ดรายเออร์", "Receiver drier"],
      ["โอริง", "O-rings"],
      ["ล้างตู้แอร์ พร้อมเช็ครั่ว", "Evaporator cleaned and leak tested"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
      ["แว็คคั่มเติมน้ำยาแอร์", "System vacuumed and gas refilled"],
    ],
  },
  {
    slug: "ford-ranger-raptor-2012-evaporator",
    title: ["ตู้แอร์ตันและรั่ว", "Blocked and leaking evaporator"],
    car: "Ford Ranger Raptor 2012",
    story: [
      "แอร์ไม่เย็น คุณลูกค้าจึงนำรถมาจอดไว้ให้ช่างเช็คระบบแอร์โดยละเอียด และซ่อมได้เลยตามที่ช่างเห็นสมควร ถอดออกมาแล้วจึงพบว่าตู้แอร์ตันและรั่ว",
      "The air-con was not cold, so the customer left the truck with us for a full check and any repair we thought it needed. We took the evaporator out and found it blocked and leaking.",
    ],
    done: [
      ["ตู้แอร์", "Evaporator"],
      ["ดรายเออร์", "Receiver drier"],
      ["วาล์ว", "Expansion valve"],
      ["โอริง", "O-rings"],
      ["ไล่ระบบ", "Whole system flushed"],
      ["เปลี่ยนถ่ายน้ำมันคอม", "Compressor oil changed"],
      ["แว็คคั่มเติมน้ำยาแอร์", "System vacuumed and gas refilled"],
    ],
  },
  {
    slug: "honda-city-2014-no-coolant",
    title: ["น้ำยาหล่อเย็นหมด แอร์ไม่เย็น", "No coolant left, no cold air"],
    car: "Honda City 2014",
    story: [
      "อยู่ๆ แอร์ก็ไม่เย็นขณะที่คุณลูกค้าขับรถกลับบ้าน ช่างพบว่าความร้อนในระบบสูงมากถึง 200 องศา เนื่องจากในระบบหม้อน้ำไม่มีน้ำยาหล่อเย็นเหลืออยู่เลย",
      "The air-con suddenly stopped cooling on the drive home. We found the system had reached 200 degrees, because there was no coolant left in the radiator.",
    ],
    done: [
      ["เติมน้ำยาหล่อเย็น", "Coolant filled"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
      ["ล้างแผงหม้อน้ำ", "Radiator cleaned"],
    ],
  },
  {
    slug: "isuzu-d-max-2012-blocked-evaporator",
    title: ["ตู้แอร์ตันและน้ำมันคอมเสื่อม", "Blocked evaporator, old oil"],
    car: "Isuzu D-Max 2012",
    story: [
      "คุณลูกค้ารู้สึกว่าแอร์ไม่ค่อยเย็นจึงนำรถเข้ามาตรวจเช็คและล้างตู้แอร์ด้วย ทำให้พบว่าตู้แอร์ตัน และน้ำมันคอมแอร์เสื่อมสภาพ ทำให้ระบบแอร์ดำ ถ้าใช้งานต่อไป น้ำมันคอมแอร์อาจเข้าไปอุดตันในคอมแอร์ และทำให้น็อคในที่สุดได้",
      "The air-con felt weak, so the customer came in for a check and a clean. The evaporator was blocked, and old compressor oil had turned the system black. If it had been left, the oil could have blocked the compressor and made it seize.",
    ],
    done: [
      ["ดรายเออร์", "Receiver drier"],
      ["วาล์ว", "Expansion valve"],
      ["โอริง", "O-rings"],
      ["สวิตช์เพรสเชอร์", "Pressure switch"],
      ["ล้างตู้แอร์ พร้อมเช็ครั่ว", "Evaporator cleaned and leak tested"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
      ["ไล่ระบบ", "Whole system flushed"],
      ["เปลี่ยนถ่ายน้ำมันคอม", "Compressor oil changed"],
      ["แว็คคั่มเติมน้ำยาแอร์", "System vacuumed and gas refilled"],
    ],
  },
  {
    slug: "honda-jazz-ge-2008-compressor",
    title: ["ชุดหน้าคลัชแหว่ง คอคอมแอร์สึก", "Broken clutch, worn compressor"],
    car: "Honda Jazz GE 2008",
    story: [
      "ต้นเหตุเกิดจากชุดหน้าคลัชแหว่ง ทำให้คอคอมแอร์สึก จึงจำเป็นต้องเปลี่ยนลูกใหม่ พร้อมล้างตู้แอร์และไล่ระบบ เนื่องจากพบว่าน้ำมันคอมแอร์ค่อนข้างเสื่อมสภาพ เปลี่ยนเป็นสีเหลืองเข้มแล้ว",
      "A broken clutch wore down the compressor shaft, so the compressor had to be replaced. We also cleaned the evaporator and flushed the system, because the oil had aged and turned dark yellow.",
    ],
    done: [
      ["คอมแอร์", "Compressor"],
      ["ฟิลเตอร์กรองแอร์", "Cabin air filter"],
      ["ดรายเออร์", "Receiver drier"],
      ["วาล์ว", "Expansion valve"],
      ["โอริง", "O-rings"],
      ["ล้างตู้แอร์ พร้อมเช็ครั่ว", "Evaporator cleaned and leak tested"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
      ["ไล่ระบบ", "Whole system flushed"],
      ["แว็คคั่มเติมน้ำยาแอร์", "System vacuumed and gas refilled"],
    ],
  },
  {
    slug: "mitsubishi-strada-l200-evaporator-slime",
    title: ["ตู้แอร์เป็นเมือก", "Slime on the evaporator"],
    car: "Mitsubishi Strada L200",
    story: [
      "คุณลูกค้านำรถเข้ามาล้างตู้แอร์ครั้งล่าสุดปี 2564 และวันนี้รู้สึกว่าแอร์ไม่ค่อยเย็น จึงให้ช่างถอดตู้แอร์ออกมาเช็คได้เลย ทำให้พบว่าตู้แอร์เป็นเมือก เนื่องจากมีการใช้น้ำหอมปรับอากาศ",
      "The evaporator was last cleaned in 2021. The air-con now felt weak, so the customer asked us to take it out and check. It was covered in slime caused by car air freshener.",
    ],
    done: [
      ["ตู้แอร์", "Evaporator"],
      ["ดรายเออร์", "Receiver drier"],
      ["วาล์ว", "Expansion valve"],
      ["โอริง", "O-rings"],
      ["ล้างตู้แอร์ พร้อมเช็ครั่ว", "Evaporator cleaned and leak tested"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
      ["เติมน้ำมันคอม", "Compressor oil topped up"],
      ["แว็คคั่มเติมน้ำยาแอร์", "System vacuumed and gas refilled"],
    ],
  },
  {
    slug: "honda-city-2009-cooling-fan",
    title: ["พัดลมระบายความร้อนไม่ทำงาน", "Cooling fan stopped working"],
    car: "Honda City 2009",
    story: [
      "อยู่ๆ แอร์ก็ไม่มีความเย็นขณะขับรถ ตรวจเช็คแล้วความร้อนขึ้นสูง เนื่องจากมอเตอร์พัดลมระบายไม่ทำงาน 1 ตัว รถยนต์จึงต้องตัดการทำงานของระบบแอร์ก่อน เพื่อให้เครื่องยนต์วิ่งต่อไปได้",
      "The air-con suddenly went warm while driving. One cooling fan motor had stopped and the engine was running hot, so the car switched the air-con off to keep the engine going.",
    ],
    done: [
      ["พัดลมระบายความร้อน", "Cooling fan motor"],
      ["ล้างแผงแอร์", "Condenser cleaned"],
    ],
  },
];
