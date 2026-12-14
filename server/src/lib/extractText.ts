// @ts-nocheck
import pdfParse from "pdf-parse";
import mammoth from "mammoth";

export type ExtractedDocument = {
  text: string;
  pageCount: number | null;
  wordCount: number;
};

export async function extractDocumentText(
  buffer: Buffer,
  mimeType: string,
  fileName: string,
): Promise<ExtractedDocument> {
  const lower = fileName.toLowerCase();
  let text = "";
  let pageCount: number | null = null;

  try {
    if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
      const result = await pdfParse(buffer);
      text = result.text || "";
      pageCount = result.numpages || null;
    } else if (
      mimeType.includes("wordprocessingml") ||
      mimeType.includes("msword") ||
      lower.endsWith(".docx") ||
      lower.endsWith(".doc")
    ) {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value || "";
    } else if (mimeType === "text/plain" || lower.endsWith(".txt")) {
      text = buffer.toString("utf-8");
    } else {
      // For PPTX, XLSX, CSV, etc., we attempt a raw text fallback
      text = buffer.toString("utf-8");
    }

    text = text
      .replace(/\u0000/g, "")
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!text || text.length < 10) {
      throw new Error(`No readable text found (got ${text.length} chars). The document may be scanned or empty.`);
    }

    return {
      text,
      pageCount,
      wordCount: text.split(/\s+/).filter(Boolean).length,
    };
  } catch (err: any) {
    console.error(`[EXTRACT] Failed to parse ${fileName}:`, err.message);
    throw err;
  }
}