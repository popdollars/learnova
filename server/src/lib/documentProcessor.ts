import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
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
    // Convert Node Buffer to Uint8Array for pdfjs-dist
    const uint8Array = new Uint8Array(buffer);
    
    const loadingTask = pdfjs.getDocument({
      data: uint8Array,
      useSystemFonts: true,
    });
    
    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;
    
    let fullText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str).join(" ");
      fullText += pageText + "\n";
    }
    text = fullText;
  } else if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    extension === "docx"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value;
  } else if (mimeType === "text/plain" || extension === "txt") {
    text = buffer.toString("utf8");
  } else {
    throw new Error("Unsupported document. Upload PDF, DOCX, or TXT.");
  }

  text = text
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!text) {
    throw new Error("No readable text found. The document may be scanned or empty.");
  }

  if (text.length > MAX_TEXT_LENGTH) {
    throw new Error("The extracted document is too large to process.");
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