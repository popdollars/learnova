import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import multer from "multer";

import { requireAuth } from "../middleware/auth.js";
import { createAdminSupabaseClient } from "./supabase.js";
import { generateAIResponse } from "./aiRouter.js";
import {
  extractDocumentText,
  splitDocumentIntoChunks,
} from "./documentProcessor.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function processDocument(
  documentId: string,
  buffer: Buffer,
  mimeType: string,
  fileName: string,
) {
  const admin = createAdminSupabaseClient();

  await admin
    .from("documents")
    .update({ processing_status: "processing" })
    .eq("id", documentId);

  try {
    const extracted = await extractDocumentText(
      buffer,
      mimeType,
      fileName,
    );

    const chunks = splitDocumentIntoChunks(extracted.text);

    const { error: contentError } = await admin
      .from("document_contents")
      .upsert({
        document_id: documentId,
        extracted_text: extracted.text,
        page_count: extracted.pageCount,
        word_count: extracted.wordCount,
        processed_at: new Date().toISOString(),
      });

    if (contentError) throw contentError;

    const { error: deleteError } = await admin
      .from("document_chunks")
      .delete()
      .eq("document_id", documentId);

    if (deleteError) throw deleteError;

    for (let start = 0; start < chunks.length; start += 100) {
      const batch = chunks.slice(start, start + 100).map(
        (content, index) => ({
          document_id: documentId,
          chunk_index: start + index,
          content,
        }),
      );

      const { error } = await admin
        .from("document_chunks")
        .insert(batch);

      if (error) throw error;
    }

    const { error: statusError } = await admin
      .from("documents")
      .update({ processing_status: "completed" })
      .eq("id", documentId);

    if (statusError) throw statusError;

    return {
      page_count: extracted.pageCount,
      word_count: extracted.wordCount,
      chunk_count: chunks.length,
      processing_status: "completed",
    };
  } catch (error) {
    await admin
      .from("document_chunks")
      .delete()
      .eq("document_id", documentId);

    await admin
      .from("documents")
      .update({ processing_status: "failed" })
      .eq("id", documentId);

    throw error;
  }
}

// JONATHAN AI CHAT WITH DOCUMENT RETRIEVAL
router.post(
  "/ai/chat",
  requireAuth,
  async (req: Request, res: Response) => {
    const userMessage =
      typeof req.body?.message === "string"
        ? req.body.message.trim().slice(0, 8000)
        : "";

    if (!userMessage) {
      res.status(400).json({
        success: false,
        message: "Message is required.",
      });
      return;
    }

    try {
      const admin = createAdminSupabaseClient();

      const documentId =
        typeof req.body?.documentId === "string" &&
        UUID_PATTERN.test(req.body.documentId)
          ? req.body.documentId
          : null;

      const searchTerms = [
        ...new Set(
          userMessage.match(/[\p{L}\p{N}]{3,}/gu) ?? [],
        ),
      ].slice(0, 10);

      let context = "";
      let sources: Array<{
        document_id: string;
        file_name: string;
        chunk_index: number;
      }> = [];

      if (searchTerms.length > 0) {
        const { data, error } = await admin.rpc(
          "search_document_chunks",
          {
            p_user_id: res.locals.user.id,
            p_query: searchTerms.join(" "),
            p_limit: 6,
            p_document_id: documentId,
          },
        );

        if (error) throw error;

        const matches = data ?? [];

        context = matches
          .map(
            (item: any, index: number) =>
              `[Source ${index + 1}: ${item.file_name}, section ${item.chunk_index + 1}]\n${item.content}`,
          )
          .join("\n\n");

        sources = matches.map((item: any) => ({
          document_id: item.document_id,
          file_name: item.file_name,
          chunk_index: item.chunk_index,
        }));
      }

      const systemPrompt = `
You are Jonathan, Learnova's intelligent AI study partner.

TEACHING STYLE:
- Explain concepts in simple, everyday English.
- Answer the actual question directly.
- Be concise, accurate and patient.
- Use a short example or analogy when it improves understanding.
- Avoid unnecessary introductions and repetitive conclusions.
- Preserve important definitions, formulas and exceptions.

DOCUMENT KNOWLEDGE:
${context
  ? `The following are retrieved passages from the student's accessible Learnova documents. Use them as your primary source when relevant. Do not claim that a document says something that is not in these passages. If the passages do not contain the answer, say so and explain using general knowledge where appropriate. Cite the source filename and section when using a passage.\n\n${context}`
  : "No relevant document passages were retrieved. Answer using your general knowledge and be honest about uncertainty."}
`;

      const reply = await generateAIResponse(
        userMessage,
        systemPrompt,
      );

      res.status(200).json({
        success: true,
        reply,
        sources,
        used_documents: sources.length > 0,
      });
    } catch (error) {
      console.error("Jonathan chat error:", error);

      res.status(500).json({
        success: false,
        message: "Jonathan could not respond. Please try again.",
      });
    }
  },
);

// DOCUMENT UPLOAD, EXTRACTION AND INDEXING
router.post(
  "/documents/upload",
  requireAuth,
  upload.single("file"),
  async (req: Request, res: Response) => {
    let uploadedPath: string | null = null;

    try {
      const file = req.file;
      const user = res.locals.user;
      const supabase = res.locals.supabase;

      if (!file) {
        res.status(400).json({
          success: false,
          message: "No file uploaded.",
        });
        return;
      }

      const extension = file.originalname
        .split(".")
        .pop()
        ?.toLowerCase();

      if (!["pdf", "docx", "txt"].includes(extension ?? "")) {
        res.status(400).json({
          success: false,
          message: "Only PDF, DOCX and TXT documents are supported.",
        });
        return;
      }

      const courseId =
        typeof req.body?.courseId === "string" &&
        req.body.courseId.trim()
          ? req.body.courseId.trim()
          : null;

      if (courseId) {
        const [{ data: enrollment }, { data: course }] =
          await Promise.all([
            supabase
              .from("enrollments")
              .select("id")
              .eq("student_id", user.id)
              .eq("course_id", courseId)
              .eq("status", "active")
              .maybeSingle(),

            supabase
              .from("courses")
              .select("id")
              .eq("id", courseId)
              .eq("instructor_id", user.id)
              .maybeSingle(),
          ]);

        if (!enrollment && !course) {
          res.status(403).json({
            success: false,
            message: "You do not have access to upload into this course.",
          });
          return;
        }
      }

      const fileHash = crypto
        .createHash("md5")
        .update(file.buffer)
        .digest("hex");

      const { data: existingDoc, error: lookupError } =
        await supabase
          .from("documents")
          .select(
            "id, file_name, file_path, processing_status, course_id",
          )
          .eq("file_hash", fileHash)
          .limit(1)
          .maybeSingle();

      if (lookupError) throw lookupError;

      if (
        existingDoc &&
        existingDoc.processing_status === "completed"
      ) {
        res.status(200).json({
          success: true,
          message: "This document is already processed.",
          document: existingDoc,
          cached: true,
        });
        return;
      }

      let documentId: string;
      let filePath: string;

      if (existingDoc) {
        documentId = existingDoc.id;
        filePath = existingDoc.file_path;
      } else {
        const safeExtension = extension ?? "bin";
        const storedName =
          `${Date.now()}_${crypto.randomUUID()}.${safeExtension}`;

        filePath = `uploads/${storedName}`;

        const { error: storageError } = await supabase.storage
          .from("documents")
          .upload(filePath, file.buffer, {
            contentType: file.mimetype,
            upsert: false,
          });

        if (storageError) throw storageError;

        uploadedPath = filePath;

        const { data: newDocument, error: insertError } =
          await supabase
            .from("documents")
            .insert({
              course_id: courseId,
              uploader_id: user.id,
              file_name: file.originalname,
              file_path: filePath,
              file_hash: fileHash,
              file_size: file.size,
              mime_type: file.mimetype,
              processing_status: "pending",
            })
            .select(
              "id, file_name, file_path, processing_status, course_id",
            )
            .single();

        if (insertError) throw insertError;

        documentId = newDocument.id;
      }

      let processing;

      try {
        processing = await processDocument(
          documentId,
          file.buffer,
          file.mimetype,
          file.originalname,
        );
      } catch (processingError) {
        console.error(
          "Document processing error:",
          processingError,
        );

        res.status(202).json({
          success: true,
          message:
            "The file was uploaded, but text extraction or indexing failed. Please check the document format.",
          document: {
            id: documentId,
            file_name: file.originalname,
            processing_status: "failed",
          },
        });
        return;
      }

      res.status(existingDoc ? 200 : 201).json({
        success: true,
        message:
          "Document uploaded, extracted and indexed successfully.",
        document: {
          id: documentId,
          file_name: file.originalname,
          file_path: filePath,
          ...processing,
        },
        cached: false,
      });
    } catch (error: any) {
      console.error("Document upload error:", error);

      if (uploadedPath) {
        await res.locals.supabase.storage
          .from("documents")
          .remove([uploadedPath]);
      }

      res.status(500).json({
        success: false,
        message: error?.message || "Document upload failed.",
      });
    }
  },
);

// DOCUMENT VAULT
router.get(
  "/documents",
  requireAuth,
  async (_req: Request, res: Response) => {
    try {
      const supabase = res.locals.supabase;

      const { data, error } = await supabase
        .from("documents")
        .select(
          "id, course_id, uploader_id, file_name, file_path, file_size, mime_type, processing_status, ai_summary, created_at",
        )
        .order("created_at", { ascending: false });

      if (error) throw error;

      res.status(200).json({
        success: true,
        documents: data ?? [],
      });
    } catch (error) {
      console.error("Document list error:", error);

      res.status(500).json({
        success: false,
        message: "Could not fetch documents.",
      });
    }
  },
);

export default router;
