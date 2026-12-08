import { extractText } from "unpdf";
import mammoth from "mammoth";

export type ExtractedDocument = {
  text: string;
  pageCount: number | null;
  wordCount: number;
};

const MAX_TEXT_LENGTH = 5_000_000;

export async function extractDocumentText(
  buffer: Buffer,
  mimeType: string,
  fileName: string,
): Promise<ExtractedDocument> {
  const extension = fileName.split(".").pop()?.toLowerCase();

  let text = "";
  let pageCount: number | null = null;

  if (mimeType === "application/pdf" || extension === "pdf") {
    console.log(`[EXTRACT] Parsing PDF: ${fileName} (${buffer.length} bytes)`);
    const uint8Array = new Uint8Array(buffer);
    const result = await extractText(uint8Array, { mergePages: true });
    text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
    pageCount = result.totalPages;
    console.log(`[EXTRACT] PDF result: ${text.length} chars, ${pageCount} pages`);
  } else if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    extension === "docx"
  ) {
    console.log(`[EXTRACT] Parsing DOCX: ${fileName} (${buffer.length} bytes)`);
    const result = await mammoth.extractRawText({ buffer });
    text = result.value;
    console.log(`[EXTRACT] DOCX result: ${text.length} chars`);
  } else if (mimeType === "text/plain" || extension === "txt") {
    text = buffer.toString("utf8");
    console.log(`[EXTRACT] TXT result: ${text.length} chars`);
  } else {
    throw new Error(`Unsupported document type: ${mimeType} / .${extension}`);
  }

  text = text
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  console.log(`[EXTRACT] After cleanup: ${text.length} chars`);

  if (!text || text.length < 10) {
    throw new Error(`No readable text found (got ${text.length} chars). The document may be scanned or empty.`);
  }

  if (text.length > MAX_TEXT_LENGTH) {
    throw new Error(`Document too large (${text.length} chars).`);
  }

  return {
    text,
    pageCount,
    wordCount: text.split(/\s+/).filter(Boolean).length,
  };
}

export function splitDocumentIntoChunks(
  text: string,
  chunkSize = 1200,
  overlap = 200,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];

  if (overlap >= chunkSize || chunkSize <= 0) {
    throw new Error("Invalid document chunk settings.");
  }

  for (let start = 0; start < words.length; start += chunkSize - overlap) {
    const chunk = words.slice(start, start + chunkSize).join(" ").trim();
    if (chunk) chunks.push(chunk);
  }

  return chunks;
}