/**
 * What a customer may attach (bug hunt, 24 Dec 2026: any file of any size was kept). Generous on
 * purpose, a real phone photo must always pass. The file is later opened in the back office, so a
 * web page or an SVG, which can carry code, is never taken as a picture.
 */
const MB = 1024 * 1024;
const MAX_IMAGE_MB = 20;
const MAX_VIDEO_MB = 95;

/** What to tell the customer about this picture, or null when it is fine. */
export function imageProblem(file: File): string | null {
  // Some phones send no type at all; it is then kept as a JPEG.
  if (file.type && (!file.type.startsWith("image/") || file.type.startsWith("image/svg")))
    return "ไฟล์นี้ไม่ใช่รูปภาพ กรุณาเลือกรูปใหม่";
  return file.size > MAX_IMAGE_MB * MB
    ? `รูปใหญ่เกินไป กรุณาใช้รูปไม่เกิน ${MAX_IMAGE_MB} MB`
    : null;
}

/** The same for a claim's video. */
export function videoProblem(file: File): string | null {
  if (file.type && !file.type.startsWith("video/"))
    return "ไฟล์นี้ไม่ใช่วิดีโอ กรุณาเลือกวิดีโอใหม่";
  return file.size > MAX_VIDEO_MB * MB
    ? `วิดีโอใหญ่เกินไป กรุณาใช้วิดีโอไม่เกิน ${MAX_VIDEO_MB} MB`
    : null;
}
