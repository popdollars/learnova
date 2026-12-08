import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import multer from "multer";

import { requireAuth } from "../middleware/auth.js";
import { createAdminSupabaseClient } from "./supabase.js";
import { generateAIResponse } from "./aiRouter.js";
import { extractDocumentText } from "./documentProcessor.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

async function signPath(supabase: any, path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(path, 3600);
  if (error) {
    console.warn("[DOC] sign failed:", path, error.message);
    return null;
  }
  return data?.signedUrl ?? null;
}

async function processDocument(
  documentId: string,
  buffer: Buffer,
  mimeType: string,
  fileName: string,
) {
  const admin = createAdminSupabaseClient();

  console.log(`[DOC] >>> START extraction ${documentId}`);
  console.log(`[DOC] file=${fileName} mime=${mimeType} size=${buffer.length}`);

  try {
    const extracted = await extractDocumentText(buffer, mimeType, fileName);
    const text = (extracted.text ?? "").trim();

    console.log(
      `[DOC] extracted ${text.length} chars, pages=${extracted.pageCount ?? 0}`,
    );

    if (text.length < 10) {
      throw new Error(`Extraction too small (${text.length} chars)`);
    }

    const { error: updateError } = await admin
      .from("documents")
      .update({
        extracted_text: text.slice(0, 50000),
        processing_status: "completed",
        processed_at: new Date().toISOString(),
        processing_error: null,
      })
      .eq("id", documentId);

    if (updateError) throw updateError;

    console.log(`[DOC] <<< SUCCESS ${documentId}`);

    return {
      page_count: extracted.pageCount ?? 0,
      word_count: extracted.wordCount ?? text.split(/\s+/).length,
      processing_status: "completed" as const,
    };
  } catch (err: any) {
    console.error(`[DOC] <<< FAILED ${documentId}:`, err?.message || err);
    await admin
      .from("documents")
      .update({
        processing_status: "failed",
        processing_error: String(err?.message || err).slice(0, 500),
      })
      .eq("id", documentId);
    throw err;
  }
}

// ============================================================
// AI CHAT — STRICT, CORE-FOCUSED, NO FLUFF
// ============================================================
router.post("/ai/chat", requireAuth, async (req: Request, res: Response) => {
  const userMessage =
    typeof req.body?.message === "string"
      ? req.body.message.trim().slice(0, 8000)
      : "";

  if (!userMessage) {
    res.status(400).json({ success: false, message: "Message is required." });
    return;
  }

  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;

    const schoolId = String(
      user.user_metadata?.institution || "default_school",
    ).trim();
    const classId = String(
      user.user_metadata?.academic_year || "default_class",
    ).trim();

    const documentId =
      typeof req.body?.documentId === "string" &&
      UUID_PATTERN.test(req.body.documentId)
        ? req.body.documentId
        : null;

    let context = "";

    // 1) Fetch Latest Assignments (Proactive)
    const { data: assignments } = await supabase
      .from("assignments")
      .select("title, due_date, description")
      .order("created_at", { ascending: false })
      .limit(3);

    if (assignments && assignments.length > 0) {
      context += "\n\n=== LATEST ASSIGNMENTS DUE ===\n";
      for (const a of assignments) {
        context += `- ${a.title} (Due: ${a.due_date}): ${a.description || "No description"}\n`;
      }
    }

    // 2) Fetch Latest Courses/Modules
    const { data: courses } = await supabase
      .from("courses")
      .select("title, code, description")
      .limit(3);

    if (courses && courses.length > 0) {
      context += "\n\n=== AVAILABLE COURSES/MODULES ===\n";
      for (const c of courses) {
        context += `- ${c.code}: ${c.title} - ${c.description || ""}\n`;
      }
    }

    // 3) Selected Document OR Recent Documents
    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
      if (doc?.extracted_text) {
        context += `\n\n=== SELECTED DOCUMENT: ${doc.file_name} ===\n${doc.extracted_text.slice(0, 8000)}`;
      }
    } else {
      const { data: recentDocs } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("uploader_id", user.id)
        .eq("processing_status", "completed")
        .order("created_at", { ascending: false })
        .limit(3);

      if (recentDocs && recentDocs.length > 0) {
        context += "\n\n=== YOUR RECENT DOCUMENTS ===\n";
        for (const d of recentDocs) {
          if (d.extracted_text) {
            context += `\n[${d.file_name}]:\n${d.extracted_text.slice(0, 4000)}\n`;
          }
        }
      }
    }

    if (!context) {
      context = "No data available yet.";
    }

    const systemPrompt = `You are Jonathan, Learnova's elite AI study partner. 

CRITICAL RULES:
1. NO BEATING AROUND THE BUSH. Start your response with the direct answer immediately.
2. FOCUS ONLY ON THE CORE FOUNDATIONS. Strip out the fluff. 
3. TEACH LIKE A YOUTUBER: Turn complex topics (like 10 pages of notes) into a simple, 1-minute explanation. Use short, punchy sentences and bullet points. 
4. USE VIBE LEARNING: Translate complex jargon into language a student can easily grasp. Give analogies if it helps, but keep it brief.
5. If the user asks about assignments or courses, look at the CONTEXT below and give a straight answer. 

DATABASE CONTEXT:
${context}`;

    const reply = await generateAIResponse(userMessage, systemPrompt);

    res.status(200).json({
      success: true,
      reply,
    });
  } catch (error) {
    console.error("AI chat error:", error);
    res
      .status(500)
      .json({ success: false, message: "AI failed to respond." });
  }
});

// ============================================================
// UPLOAD
// ============================================================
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
        res.status(400).json({ success: false, message: "No file uploaded." });
        return;
      }

      const extension = file.originalname.split(".").pop()?.toLowerCase();
      
      const allowedExtensions = ["pdf", "docx", "txt", "pptx", "xlsx", "csv", "md"];
      if (!allowedExtensions.includes(extension ?? "")) {
        res.status(400).json({
          success: false,
          message: `Unsupported format. Allowed: ${allowedExtensions.join(", ")}`,
        });
        return;
      }

      const courseId = readText(req.body?.courseId, 100) || null;
      const category = readText(req.body?.category, 50) || "Personal";

      const schoolId = String(
        user.user_metadata?.institution || "default_school",
      ).trim();
      const classId = String(
        user.user_metadata?.academic_year || "default_class",
      ).trim();

      const fileHash = crypto
        .createHash("md5")
        .update(file.buffer)
        .digest("hex");

      const { data: existingDoc, error: lookupError } = await supabase
        .from("documents")
        .select(
          "id, file_name, file_path, processing_status, course_id, mime_type, school_id, class_id",
        )
        .eq("file_hash", fileHash)
        .limit(1)
        .maybeSingle();

      if (lookupError) throw lookupError;

      if (existingDoc) {
        const url = await signPath(supabase, existingDoc.file_path);
        res.status(200).json({
          success: true,
          message: "File already exists in the vault.",
          document: { ...existingDoc, url },
          cached: true,
        });
        return;
      }

      let documentId: string;
      let filePath: string;

      const safeExt = extension ?? "bin";
      const storedName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${safeExt}`;
      filePath = `${schoolId}/${classId}/${storedName}`;

      const { error: storageError } = await supabase.storage
        .from("documents")
        .upload(filePath, file.buffer, {
          contentType: file.mimetype,
          upsert: false,
        });
      if (storageError) throw storageError;
      uploadedPath = filePath;

      const { data: newDoc, error: insertError } = await supabase
        .from("documents")
        .insert({
          course_id: courseId,
          uploader_id: user.id,
          file_name: file.originalname,
          file_path: filePath,
          file_hash: fileHash,
          file_size: file.size,
          mime_type: file.mimetype,
          school_id: schoolId,
          class_id: classId,
          category: category,
          processing_status: "pending",
        })
        .select(
          "id, file_name, file_path, processing_status, course_id, mime_type, school_id, class_id, category",
        )
        .single();

      if (insertError) throw insertError;
      documentId = newDoc.id;

      let processing;
      try {
        processing = await processDocument(
          documentId,
          file.buffer,
          file.mimetype,
          file.originalname,
        );
      } catch (procErr: any) {
        res.status(202).json({
          success: false,
          message:
            procErr?.message ||
            "Uploaded but text extraction failed. Check the file format.",
          document: {
            id: documentId,
            file_name: file.originalname,
            file_path: filePath,
            processing_status: "failed",
          },
        });
        return;
      }

      const url = await signPath(supabase, filePath);

      res.status(201).json({
        success: true,
        message: "Document uploaded and processed.",
        document: {
          id: documentId,
          file_name: file.originalname,
          file_path: filePath,
          mime_type: file.mimetype,
          school_id: schoolId,
          class_id: classId,
          category,
          url,
          ...processing,
        },
        cached: false,
      });
    } catch (error: any) {
      console.error("Document upload error:", error);
      if (uploadedPath) {
        try {
          await res.locals.supabase.storage
            .from("documents")
            .remove([uploadedPath]);
        } catch {}
      }
      res.status(500).json({
        success: false,
        message: error?.message || "Document upload failed.",
      });
    }
  },
);

// ============================================================
// LIST
// ============================================================
router.get("/documents", requireAuth, async (_req: Request, res: Response) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;

    const schoolId = String(
      user.user_metadata?.institution || "default_school",
    ).trim();
    const classId = String(
      user.user_metadata?.academic_year || "default_class",
    ).trim();

    const { data, error } = await supabase
      .from("documents")
      .select(
        "id, course_id, uploader_id, file_name, file_path, file_size, mime_type, category, processing_status, processing_error, school_id, class_id, created_at",
      )
      .eq("school_id", schoolId)
      .eq("class_id", classId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const documents = await Promise.all(
      (data ?? []).map(async (doc: any) => {
        const url = await signPath(supabase, doc.file_path);
        return { ...doc, url };
      }),
    );

    res.status(200).json({ success: true, documents });
  } catch (error: any) {
    console.error("Document list error:", error);
    res
      .status(500)
      .json({ success: false, message: "Could not fetch documents." });
  }
});

// ============================================================
// GET ONE
// ============================================================
router.get(
  "/documents/:id",
  requireAuth,
  async (req: Request, res: Response) => {
    try {
      const supabase = res.locals.supabase;

      const { data, error } = await supabase
        .from("documents")
        .select(
          "id, course_id, uploader_id, file_name, file_path, file_size, mime_type, category, processing_status, extracted_text, school_id, class_id, created_at",
        )
        .eq("id", req.params.id)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        res.status(404).json({ success: false, message: "Document not found." });
        return;
      }

      const url = await signPath(supabase, data.file_path);
      res.json({ success: true, document: { ...data, url } });
    } catch (error: any) {
      console.error("Document get error:", error);
      res
        .status(500)
        .json({ success: false, message: "Could not fetch document." });
    }
  },
);

// ============================================================
// STATUS
// ============================================================
router.get(
  "/documents/:id/status",
  requireAuth,
  async (req: Request, res: Response) => {
    const { data, error } = await res.locals.supabase
      .from("documents")
      .select("id, processing_status, processing_error")
      .eq("id", req.params.id)
      .maybeSingle();
    if (error || !data) {
      res.status(404).json({ success: false });
      return;
    }
    res.json({ success: true, document: data });
  },
);

// ============================================================
// DELETE
// ============================================================
router.delete(
  "/documents/:id",
  requireAuth,
  async (req: Request, res: Response) => {
    try {
      const supabase = res.locals.supabase;
      const user = res.locals.user;

      const { data: doc, error: fetchError } = await supabase
        .from("documents")
        .select("file_path, uploader_id")
        .eq("id", req.params.id)
        .maybeSingle();

      if (fetchError || !doc) {
        res.status(404).json({ success: false, message: "Document not found." });
        return;
      }

      if (doc.uploader_id !== user.id) {
        res.status(403).json({
          success: false,
          message: "You can only delete your own documents.",
        });
        return;
      }

      await supabase.storage.from("documents").remove([doc.file_path]);

      const { error: dbError } = await supabase
        .from("documents")
        .delete()
        .eq("id", req.params.id);

      if (dbError) throw dbError;

      res.json({ success: true, message: "Document deleted successfully." });
    } catch (error: any) {
      console.error("Delete error:", error);
      res.status(500).json({
        success: false,
        message: error?.message || "Failed to delete document.",
      });
    }
  },
);

export default router;