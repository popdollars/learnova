import "dotenv/config";
import { randomUUID } from "node:crypto";
import crypto from "node:crypto";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import helmet from "helmet";
import multer from "multer";

import {
  createAdminSupabaseClient,
  createPublicSupabaseClient,
  createUserSupabaseClient,
} from "./lib/supabase.js";

import { requireAuth } from "./middleware/auth.js";
import { generateAIResponse } from "./lib/aiRouter.js";
import documentIntelligenceRouter from "./lib/documentIntelligence.js";
import { extractDocumentText } from "./lib/documentProcessor.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);

app.disable("x-powered-by");
app.use(helmet());

app.use(cors({
  origin: [
    "http://localhost:5173",
    "http://localhost:5174",
    "https://learnova-one-psi.vercel.app",
    "http://10.28.168.131:5173",
    "http://10.28.168.131:5174",
  ],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "apikey",
    "x-learnova-session",
  ],
}));

app.use(express.json({ limit: "1mb" }));
app.use("/api", documentIntelligenceRouter);

const upload = multer({ 
  storage: multer.memoryStorage(), 
  limits: { fileSize: 10 * 1024 * 1024 } 
});

function readText(value: unknown, maxLength: number): string {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

async function processDocumentAsync(documentId: string, buffer: Buffer, mime: string, name: string) {
  const admin = createAdminSupabaseClient();
  
  console.log(`[DOC] >>> STARTING extraction for ${documentId}`);
  console.log(`[DOC] File: ${name}, MIME: ${mime}, Size: ${buffer.length} bytes`);
  
  try {
    const extracted = await extractDocumentText(buffer, mime, name);
    const text = extracted.text;
    
    console.log(`[DOC] Extracted ${text.length} chars, ${extracted.pageCount || 0} pages`);
    
    if (!text || text.length < 10) {
      throw new Error(`Empty extraction (${text.length} chars)`);
    }
    
    const { error: updateError } = await admin.from("documents").update({
      extracted_text: text.slice(0, 50000),
      processing_status: "completed",
      processed_at: new Date().toISOString(),
    }).eq("id", documentId);
    
    if (updateError) {
      console.error(`[DOC] Database update failed:`, updateError);
      throw updateError;
    }
    
    console.log(`[DOC] <<< SUCCESS ${documentId}`);
  } catch (err: any) {
    console.error(`[DOC] <<< FAILED ${documentId}:`, err?.message || err);
    
    await admin.from("documents").update({
      processing_status: "failed",
      processing_error: String(err?.message || err).slice(0, 500),
    }).eq("id", documentId);
  }
}

async function activateSession(
  accessToken: string,
  deviceLabel: string,
) {
  const sessionId = randomUUID();
  const client = createUserSupabaseClient(accessToken);

  console.log("[SESSION] Creating session...");

  try {
    const { data, error } = await (client as any).rpc(
      "start_user_session",
      {
        p_session_id: sessionId,
        p_device_label: deviceLabel || "Unknown device",
      },
    );

    if (error) {
      console.warn("[SESSION] Supabase RPC failed, falling back:", error.message);
      return { sessionId, sessionInfo: null };
    }

    console.log("[SESSION] Session created successfully.");
    return { sessionId, sessionInfo: data };
  } catch (err) {
    console.warn("[SESSION] Exception:", err);
    return { sessionId, sessionInfo: null };
  }
}

function sendLoginResponse(
  res: Response,
  session: any,
  user: any,
  sessionInfo: any,
) {
  res.status(200).json({
    success: true,
    message: "Login successful.",
    user: {
      id: user.id,
      email: user.email,
    },
    session: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at,
      token_type: session.token_type,
      session_id: sessionInfo.sessionId,
    },
    security: sessionInfo.sessionInfo,
  });
}

app.get("/api/health", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Learnova API is running.",
    service: "Learnova Backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    status: "ok",
    message: "Learnova API is running.",
    service: "Learnova Backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/supabase-health", async (_req: Request, res: Response) => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    res.status(500).json({
      success: false,
      message: "Supabase configuration is missing.",
    });
    return;
  }

  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: key },
      signal: AbortSignal.timeout(8000),
    });

    res.status(response.ok ? 200 : 502).json({
      success: response.ok,
      message: response.ok
        ? "Learnova is connected to Supabase Auth."
        : "Supabase Auth returned an error.",
      status: response.status,
    });
  } catch {
    res.status(502).json({
      success: false,
      message: "Could not reach Supabase.",
    });
  }
});

app.post("/api/auth/register", async (req: Request, res: Response) => {
  const email = readText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string"
    ? req.body.password
    : "";

  const displayName = readText(req.body?.displayName, 100);
  const phoneNumber = readText(req.body?.phoneNumber, 20);
  const address = readText(req.body?.address, 250);
  const institution = readText(req.body?.institution, 150);
  const faculty = readText(req.body?.faculty, 150);
  const academicYear = readText(req.body?.academicYear, 50);
  const englishLevel = readText(req.body?.englishLevel, 50);
  const deviceLabel = readText(req.body?.deviceLabel, 100);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({
      success: false,
      message: "Enter a valid email address.",
    });
    return;
  }

  if (password.length < 8 || password.length > 128) {
    res.status(400).json({
      success: false,
      message: "Password must contain between 8 and 128 characters.",
    });
    return;
  }

  if (!displayName) {
    res.status(400).json({
      success: false,
      message: "Your full name is required.",
    });
    return;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    res.status(400).json({
      success: false,
      message: "Enter a valid international phone number, including country code.",
    });
    return;
  }

  if (!address || !institution || !faculty || !academicYear || !englishLevel) {
    res.status(400).json({
      success: false,
      message: "Complete all student registration details.",
    });
    return;
  }

  try {
    const admin = createAdminSupabaseClient();

    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        phone: phoneNumber,
        user_metadata: {
          display_name: displayName,
          phone_number: phoneNumber,
          address,
          institution,
          faculty,
          academic_year: academicYear,
          english_level: englishLevel,
          role: "student",
        },
      });

    if (createError || !created.user) {
      res.status(400).json({
        success: false,
        message: createError?.message || "Account registration could not be completed.",
      });
      return;
    }

    const client = createPublicSupabaseClient();

    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      res.status(503).json({
        success: false,
        message: "Your account was created, but automatic login could not be completed. Please sign in.",
      });
      return;
    }

    const sessionInfo = await activateSession(
      data.session.access_token,
      deviceLabel,
    );

    res.status(201).json({
      success: true,
      requiresEmailConfirmation: false,
      message: "Account created successfully. Welcome to Learnova.",
      user: {
        id: data.user.id,
        email: data.user.email,
        display_name: displayName,
        phone_number: phoneNumber,
        address,
        institution,
        faculty,
        academic_year: academicYear,
        english_level: englishLevel,
      },
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
        token_type: data.session.token_type,
        session_id: sessionInfo.sessionId,
      },
      security: sessionInfo.sessionInfo,
    });
  } catch (error) {
    console.error("Registration error:", error);

    res.status(503).json({
      success: false,
      message: "Registration could not be completed. Please try again.",
    });
  }
});

app.post("/api/auth/login", async (req: Request, res: Response) => {
  const email = readText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string"
    ? req.body.password
    : "";
  const deviceLabel = readText(req.body?.deviceLabel, 100);

  if (!email || !password) {
    res.status(400).json({
      success: false,
      message: "Email and password are required.",
    });
    return;
  }

  try {
    const client = createPublicSupabaseClient();

    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      res.status(401).json({
        success: false,
        code: "LOGIN_FAILED",
        message: "Email or password is incorrect.",
      });
      return;
    }

    const sessionInfo = await activateSession(
      data.session.access_token,
      deviceLabel,
    );

    sendLoginResponse(res, data.session, data.user, sessionInfo);
  } catch (error) {
    console.error("Login error:", error);

    res.status(503).json({
      success: false,
      message: "Login could not be completed. Please try again.",
    });
  }
});

app.post("/api/auth/logout", requireAuth, async (_req, res) => {
  const client = res.locals.supabase;
  const sessionId = res.locals.sessionId;

  try {
    await (client as any).rpc(
      "end_user_session",
      { p_session_id: sessionId },
    );
  } catch (error) {
    console.error("Logout RPC error:", error);
  }

  res.status(200).json({
    success: true,
    message: "You have been logged out.",
  });
});

app.get("/api/auth/me", requireAuth, async (_req, res) => {
  const user = res.locals.user;
  const supabase = res.locals.supabase;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, display_name, role, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({
      success: false,
      message: "Could not retrieve the user profile.",
    });
    return;
  }

  res.status(200).json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      metadata: user.user_metadata,
    },
    profile,
  });
});

app.get("/api/student/dashboard", requireAuth, async (_req, res) => {
  const user = res.locals.user;
  const supabase = res.locals.supabase;

  try {
    const { data: enrollments, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id, course_id, status, enrolled_at")
      .eq("student_id", user.id);

    if (enrollmentError) throw enrollmentError;

    const enrollmentRows = enrollments ?? [];
    const courseIds = [...new Set(
      enrollmentRows.map((row: any) => row.course_id).filter(Boolean)
    )];

    let courses: any[] = [];
    let lessons: any[] = [];
    let progress: any[] = [];

    if (courseIds.length > 0) {
      const [courseResult, lessonResult, progressResult] =
        await Promise.all([
          supabase
            .from("courses")
            .select("id, title, code, description, category, level, status")
            .in("id", courseIds),

          supabase
            .from("lessons")
            .select("id, course_id, title, position")
            .in("course_id", courseIds)
            .order("position", { ascending: true }),

          supabase
            .from("lesson_progress")
            .select("lesson_id, completed_at")
            .eq("student_id", user.id),
        ]);

      if (courseResult.error) throw courseResult.error;
      if (lessonResult.error) throw lessonResult.error;
      if (progressResult.error) throw progressResult.error;

      courses = courseResult.data ?? [];
      lessons = lessonResult.data ?? [];
      progress = progressResult.data ?? [];
    }

    const { data: records, error: recordsError } = await supabase
      .from("academic_records")
      .select("id, course_id, assessment_name, score, max_score, feedback, recorded_at")
      .eq("student_id", user.id)
      .order("recorded_at", { ascending: false });

    if (recordsError) throw recordsError;

    const completedLessonIds = new Set(
      progress.map((item: any) => item.lesson_id)
    );

    const studentCourses = enrollmentRows.map((enrollment: any) => {
      const course = courses.find(
        (item: any) => item.id === enrollment.course_id
      );

      if (!course) return null;

      const courseLessons = lessons.filter(
        (lesson: any) => lesson.course_id === course.id
      );

      const completed = courseLessons.filter(
        (lesson: any) => completedLessonIds.has(lesson.id)
      ).length;

      const total = courseLessons.length;

      return {
        enrollment_id: enrollment.id,
        enrolled_at: enrollment.enrolled_at,
        enrollment_status: enrollment.status,
        id: course.id,
        title: course.title,
        code: course.code,
        description: course.description,
        category: course.category,
        level: course.level,
        total_lessons: total,
        completed_lessons: completed,
        progress_percent: total > 0
          ? Math.round((completed / total) * 100)
          : 0,
      };
    }).filter(Boolean);

    const academicRecords = records ?? [];
    const scoredRecords = academicRecords.filter(
      (record: any) =>
        typeof record.score === "number" &&
        typeof record.max_score === "number" &&
        record.max_score > 0
    );

    const averagePerformance = scoredRecords.length > 0
      ? Math.round(
          scoredRecords.reduce(
            (sum: number, record: any) =>
              sum + (record.score / record.max_score) * 100,
            0
          ) / scoredRecords.length
        )
      : null;

    res.status(200).json({
      success: true,
      student: {
        id: user.id,
        email: user.email,
      },
      summary: {
        enrolled_courses: studentCourses.length,
        completed_lessons: progress.length,
        academic_records: academicRecords.length,
        average_performance: averagePerformance,
      },
      courses: studentCourses,
      academic_records: academicRecords,
    });
  } catch (error) {
    console.error("Student dashboard error:", error);

    res.status(500).json({
      success: false,
      message: "Student dashboard data could not be loaded.",
    });
  }
});

app.get("/api/student/courses/:courseId", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const courseId = String(req.params.courseId);

    const { data: enrollment, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", user.id)
      .eq("course_id", courseId)
      .maybeSingle();

    if (enrollmentError) throw enrollmentError;

    if (!enrollment) {
      res.status(404).json({
        success: false,
        message: "Course not found in your enrolments.",
      });
      return;
    }

    const [courseResult, lessonsResult] = await Promise.all([
      supabase.from("courses")
        .select("id, title, code, description, category, level, status")
        .eq("id", courseId)
        .maybeSingle(),

      supabase.from("lessons")
        .select("id, course_id, title, content, position")
        .eq("course_id", courseId)
        .order("position", { ascending: true }),
    ]);

    if (courseResult.error) throw courseResult.error;
    if (lessonsResult.error) throw lessonsResult.error;

    if (!courseResult.data) {
      res.status(404).json({
        success: false,
        message: "Course not found.",
      });
      return;
    }

    const lessons = lessonsResult.data ?? [];
    let progress: { lesson_id: string }[] = [];

    if (lessons.length > 0) {
      const { data, error } = await supabase
        .from("lesson_progress")
        .select("lesson_id")
        .eq("student_id", user.id)
        .in("lesson_id", lessons.map((lesson: any) => lesson.id));

      if (error) throw error;
      progress = data ?? [];
    }

    const completedIds = new Set(
      progress.map(item => item.lesson_id)
    );

    res.json({
      success: true,
      course: courseResult.data,
      lessons: lessons.map((lesson: any) => ({
        ...lesson,
        completed: completedIds.has(lesson.id),
      })),
    });
  } catch (error) {
    console.error("Course details error:", error);

    res.status(500).json({
      success: false,
      message: "Course details could not be loaded.",
    });
  }
});

app.get("/api/student/lessons/:lessonId", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const lessonId = String(req.params.lessonId);

    const { data: lesson, error: lessonError } = await supabase
      .from("lessons")
      .select("id, course_id, title, content, position")
      .eq("id", lessonId)
      .maybeSingle();

    if (lessonError) throw lessonError;

    if (!lesson) {
      res.status(404).json({
        success: false,
        message: "Lesson not found.",
      });
      return;
    }

    const { data: enrollment, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", user.id)
      .eq("course_id", lesson.course_id)
      .maybeSingle();

    if (enrollmentError) throw enrollmentError;

    if (!enrollment) {
      res.status(404).json({
        success: false,
        message: "Lesson not found in your enrolled courses.",
      });
      return;
    }

    const { data: progress, error: progressError } = await supabase
      .from("lesson_progress")
      .select("id")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .limit(1)
      .maybeSingle();

    if (progressError) throw progressError;

    res.json({
      success: true,
      lesson,
      completed: Boolean(progress),
    });
  } catch (error) {
    console.error("Lesson retrieval error:", error);

    res.status(500).json({
      success: false,
      message: "Lesson could not be loaded.",
    });
  }
});

app.post("/api/student/lessons/:lessonId/complete", requireAuth, async (req, res) => {
  try {
    const user = res.locals.user;
    const supabase = res.locals.supabase;
    const lessonId = String(req.params.lessonId);

    const { data: lesson, error: lessonError } = await supabase
      .from("lessons")
      .select("id, course_id")
      .eq("id", lessonId)
      .maybeSingle();

    if (lessonError) throw lessonError;

    if (!lesson) {
      res.status(404).json({
        success: false,
        message: "Lesson not found.",
      });
      return;
    }

    const { data: enrollment, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", user.id)
      .eq("course_id", lesson.course_id)
      .maybeSingle();

    if (enrollmentError) throw enrollmentError;

    if (!enrollment) {
      res.status(404).json({
        success: false,
        message: "Lesson not found in your enrolled courses.",
      });
      return;
    }

    const { data: existing, error: existingError } = await supabase
      .from("lesson_progress")
      .select("id")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .limit(1)
      .maybeSingle();

    if (existingError) throw existingError;

    if (!existing) {
      const { error: insertError } = await supabase
        .from("lesson_progress")
        .insert({
          student_id: user.id,
          lesson_id: lessonId,
        });

      if (insertError) throw insertError;
    }

    res.json({
      success: true,
      completed: true,
    });
  } catch (error) {
    console.error("Lesson completion error:", error);

    res.status(500).json({
      success: false,
      message: "Lesson completion could not be saved.",
    });
  }
});

app.post("/api/ai/chat", requireAuth, async (req, res) => {
  const userMessage = req.body.message;
  const documentId = req.body.documentId;
  
  if (!userMessage || typeof userMessage !== 'string') {
    return res.status(400).json({ success: false, message: "Message is required." });
  }
  
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    
    const schoolId = String(user.user_metadata?.institution || "default_school").trim();
    const classId = String(user.user_metadata?.academic_year || "default_class").trim();

    const questionHash = crypto.createHash('md5').update(userMessage.toLowerCase().trim()).digest('hex');

    const { data: cached } = await supabase
      .from('ai_cache')
      .select('answer')
      .eq('question_hash', questionHash)
      .eq('school_id', schoolId)
      .eq('class_id', classId)
      .maybeSingle();

    if (cached && cached.answer) {
      console.log("[AI CACHE] Hit! Returning saved answer.");
      return res.status(200).json({ success: true, reply: cached.answer, cached: true });
    }

    let contextString = "";

    if (documentId) {
      const { data: doc } = await supabase
        .from("documents")
        .select("file_name, extracted_text")
        .eq("id", documentId)
        .maybeSingle();
        
      if (doc?.extracted_text) {
        contextString += `\n\nSOURCE DOCUMENT (${doc.file_name}):\n${doc.extracted_text.slice(0, 6000)}`;
      }
    }

    const { data: enrollments } = await supabase
      .from("enrollments")
      .select("course_id")
      .eq("student_id", user.id);

    if (enrollments && enrollments.length > 0) {
      const courseIds = enrollments.map(e => e.course_id);
      
      const { data: lessons } = await supabase
        .from("lessons")
        .select("title, content")
        .in("course_id", courseIds)
        .limit(10);

      if (lessons) {
        contextString += "\n\nRECENT LESSONS:\n" + 
          lessons.map(l => `- ${l.title}: ${(l.content || '').substring(0, 200)}...`).join("\n");
      }
    }

    const { data: sharedDocs } = await supabase
      .from("documents")
      .select("file_name, extracted_text")
      .eq("school_id", schoolId)
      .eq("class_id", classId)
      .eq("processing_status", "completed")
      .neq("category", "Personal")
      .limit(3);

    if (sharedDocs && sharedDocs.length > 0) {
      contextString += "\n\nCLASS MATERIALS:\n" + 
        sharedDocs.map(d => `[${d.file_name}]: ${(d.extracted_text || "").slice(0, 500)}`).join("\n\n");
    }

    if (!contextString) {
      contextString = "No materials uploaded yet.";
    }

    const systemPrompt = `You are Jonathan, an AI tutor for Rwandan students using the Learnova platform.
    
    CRITICAL INSTRUCTIONS:
    1. Keep all answers EXTREMELY short. Maximum 2-3 sentences. 
    2. If explaining a concept, give the core idea in one sentence, then wait for the user to ask for more.
    3. Focus ONLY on what the user is studying, their uploaded materials, or local Rwandan curriculum.
    4. Do not write long lists, tables, or paragraphs. No fluff.
    5. If the user asks for more detail, you may expand, but still keep it structured and brief.
    6. Do not use global examples unless specifically asked. Focus on Rwanda and the student's data.
    
    Here is the student's current learning context:
    ${contextString}`;

    const aiResponse = await generateAIResponse(userMessage, systemPrompt);

    await supabase.from('ai_cache').insert({
      question_hash: questionHash,
      question: userMessage,
      answer: aiResponse,
      school_id: schoolId,
      class_id: classId,
    });
    
    res.status(200).json({ success: true, reply: aiResponse, cached: false });
  } catch (error) {
    console.error("AI Chat error:", error);
    res.status(500).json({ success: false, message: "AI failed to respond." });
  }
});

// ==========================================
// DOCUMENT UPLOAD — AWAITS EXTRACTION
// ==========================================
app.post("/api/documents/upload", requireAuth, upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    
    if (!file) {
      return res.status(400).json({ success: false, message: "No file uploaded." });
    }

    const courseId = readText(req.body?.courseId, 100) || null;
    const category = readText(req.body?.category, 50) || "Personal";
    
    const fileHash = crypto.createHash('md5').update(file.buffer).digest('hex');
    const supabase = res.locals.supabase;
    const user = res.locals.user;

    const schoolId = String(user.user_metadata?.institution || "default_school").trim();
    const classId = String(user.user_metadata?.academic_year || "default_class").trim();

    const { data: existingDoc } = await supabase
      .from('documents')
      .select('id, file_name, file_path, processing_status')
      .eq('file_hash', fileHash)
      .eq('school_id', schoolId)
      .eq('class_id', classId)
      .maybeSingle();

    if (existingDoc) {
      return res.status(200).json({ 
        success: true, message: "File already exists in the shared vault.", document: existingDoc, cached: true 
      });
    }

    const fileExt = file.originalname.split('.').pop() || "bin";
    const fileName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${fileExt}`;
    const filePath = `${schoolId}/${classId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('documents')
      .upload(filePath, file.buffer, {
        contentType: file.mimetype, 
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: newDoc, error: dbError } = await supabase
      .from('documents')
      .insert({
        course_id: courseId || null,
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
      .select()
      .single();

    if (dbError) throw dbError;

    // CRITICAL: await instead of void so extraction finishes
    await processDocumentAsync(newDoc.id, file.buffer, file.mimetype, file.originalname);

    // Re-fetch to get the final status
    const { data: finalDoc } = await supabase
      .from('documents')
      .select('*')
      .eq('id', newDoc.id)
      .maybeSingle();

    if (finalDoc?.processing_status === 'failed') {
      return res.status(500).json({
        success: false,
        message: finalDoc.processing_error || "Document processing failed.",
        document: finalDoc,
      });
    }

    res.status(201).json({ 
      success: true, 
      message: "File uploaded and processed.", 
      document: finalDoc || newDoc 
    });
  } catch (error: any) {
    console.error("Upload error:", error);
    res.status(500).json({ success: false, message: error.message || "Upload failed." });
  }
});

app.get("/api/documents", requireAuth, async (_req, res) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;

    const schoolId = String(user.user_metadata?.institution || "default_school").trim();
    const classId = String(user.user_metadata?.academic_year || "default_class").trim();

    const { data: documents, error } = await supabase
      .from('documents')
      .select('*')
      .eq('school_id', schoolId)
      .eq('class_id', classId)
      .eq('processing_status', 'completed')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const docsWithUrls = await Promise.all((documents || []).map(async (doc: any) => {
      const { data } = await supabase.storage
        .from('documents')
        .createSignedUrl(doc.file_path, 3600);
      return { ...doc, url: data?.signedUrl };
    }));

    res.status(200).json({ success: true, documents: docsWithUrls });
  } catch (error: any) {
    console.error("Fetch docs error:", error);
    res.status(500).json({ success: false, message: "Could not fetch documents." });
  }
});

app.get("/api/documents/:id/status", requireAuth, async (req, res) => {
  const { data, error } = await res.locals.supabase
    .from("documents")
    .select("id, processing_status, processing_error")
    .eq("id", req.params.id)
    .maybeSingle();
    
  if (error || !data) return res.status(404).json({ success: false });
  res.json({ success: true, document: data });
});

app.delete("/api/documents/:id", requireAuth, async (req, res) => {
  try {
    const supabase = res.locals.supabase;
    const user = res.locals.user;
    const docId = req.params.id;

    const { data: doc, error: fetchError } = await supabase
      .from("documents")
      .select("file_path, uploader_id")
      .eq("id", docId)
      .maybeSingle();

    if (fetchError || !doc) {
      return res.status(404).json({ success: false, message: "Document not found." });
    }

    if (doc.uploader_id !== user.id) {
      return res.status(403).json({ success: false, message: "You can only delete your own documents." });
    }

    const { error: storageError } = await supabase.storage
      .from("documents")
      .remove([doc.file_path]);

    if (storageError) throw storageError;

    const { error: dbError } = await supabase
      .from("documents")
      .delete()
      .eq("id", docId);

    if (dbError) throw dbError;

    res.status(200).json({ success: true, message: "Document deleted successfully." });
  } catch (error: any) {
    console.error("Delete error:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to delete document." });
  }
});

app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found.",
  });
});

const errorHandler: ErrorRequestHandler = (
  _error,
  _req,
  res,
  _next,
) => {
  res.status(500).json({
    success: false,
    message: "An internal server error occurred.",
  });
};

app.use(errorHandler);

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Learnova API running at http://localhost:${PORT}`);
});

const shutdown = (signal: string) => {
  console.log(`${signal} received. Closing Learnova API...`);

  server.close(() => {
    console.log("Learnova API stopped safely.");
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));