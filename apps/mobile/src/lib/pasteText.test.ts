import { describe, expect, it } from "vitest";
import { pastedText } from "./pasteText";

// Owner, 8 Dec 2026: "i pasted content here, and it keeps adding extra line. make it follow the
// original content i copy. if it has extra line > show extra line. if it not > not extra line".
// Web pages and shop editors hand the browser one <p> per line; the browser's plain text puts an
// empty line after every <p>, which is the extra line. The copied HTML says where the lines are.
describe("pastedText", () => {
  it("given one <p> per line > then one line each, no empty line between", () => {
    const html = "<p>👨🏻‍🔧 คำแนะนำจากช่าง</p><p>หน้าคลัชขาด</p><p>แต่ควรให้ช่างตรวจสอบ</p>";
    const plain = "👨🏻‍🔧 คำแนะนำจากช่าง\n\nหน้าคลัชขาด\n\nแต่ควรให้ช่างตรวจสอบ";
    expect(pastedText(html, plain)).toBe("👨🏻‍🔧 คำแนะนำจากช่าง\nหน้าคลัชขาด\nแต่ควรให้ช่างตรวจสอบ");
  });

  it("given an empty line in the original > then that empty line stays", () => {
    expect(pastedText("<p>a</p><p><br></p><p>b</p>", "a\n\n\n\nb")).toBe("a\n\nb");
    expect(pastedText("<div>a</div><div><br></div><div>b</div>", "")).toBe("a\n\nb");
    expect(pastedText("a<br><br>b", "")).toBe("a\n\nb");
  });

  it("given <br> line breaks and nested blocks > then each break once", () => {
    expect(pastedText("<div><div>a<br>b</div></div><div>c</div>", "")).toBe("a\nb\nc");
    expect(pastedText("<ul><li>one</li><li>two</li></ul>", "")).toBe("one\ntwo");
  });

  it("given the page's own line breaks and spaces inside the HTML > then read as HTML does", () => {
    expect(
      pastedText("<p>ของแท้\n   ขนาด 14&nbsp;นิ้ว</p>\n<p>A &amp; B &lt;3&gt; &#128512;</p>", ""),
    ).toBe("ของแท้ ขนาด 14 นิ้ว\nA & B <3> 😀");
  });

  it("given a clipboard page wrapper (head, style, comments) > then only the copied words", () => {
    const html =
      '<html><head><meta charset="utf-8"><style>p{margin:0}</style></head><body><!--StartFragment--><p>a</p><p>b</p><!--EndFragment--></body></html>';
    expect(pastedText(html, "a\n\nb")).toBe("a\nb");
  });

  it("given no HTML, or text laid out as-is (pre) > then the plain text, untouched", () => {
    expect(pastedText("", "a\n\nb\nc")).toBe("a\n\nb\nc");
    expect(pastedText(null, "a\nb")).toBe("a\nb");
    expect(pastedText("<pre>a\n\nb</pre>", "a\n\nb")).toBe("a\n\nb");
    expect(pastedText('<span style="white-space: pre">a\nb</span>', "a\nb")).toBe("a\nb");
  });

  it("given Windows line ends in plain text > then plain \\n", () => {
    expect(pastedText("", "a\r\nb")).toBe("a\nb");
  });
});
