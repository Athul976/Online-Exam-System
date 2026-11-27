const express = require("express");
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();


/*
===========================================================
GET /api/exams

Get currently available exams
===========================================================
*/

router.get("/", authMiddleware, async (req, res) => {
    try {
        const result = await db.query(
            `
            SELECT
                id,
                title,
                description,
                duration,
                start_time,
                end_time,
                created_at
            FROM exams
            WHERE
                (start_time IS NULL OR NOW() >= start_time)
                AND
                (end_time IS NULL OR NOW() <= end_time)
            ORDER BY id DESC
            `
        );

        res.json(result.rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to fetch exams"
        });
    }
});


/*
===========================================================
GET /api/exams/:id

Get exam details and questions

IMPORTANT:
correct_answer is NOT sent to student.
===========================================================
*/

router.get("/:id", authMiddleware, async (req, res) => {
    try {
        const examId = req.params.id;

        const examResult = await db.query(
            `
            SELECT
                id,
                title,
                description,
                duration,
                start_time,
                end_time
            FROM exams
            WHERE id = $1
            `,
            [examId]
        );

        if (examResult.rows.length === 0) {
            return res.status(404).json({
                message: "Exam not found"
            });
        }

        const questionResult = await db.query(
            `
            SELECT
                id,
                question_text,
                question_type,
                option_a,
                option_b,
                option_c,
                option_d,
                marks
            FROM questions
            WHERE exam_id = $1
            ORDER BY id
            `,
            [examId]
        );

        res.json({
            exam: examResult.rows[0],
            questions: questionResult.rows
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to fetch exam"
        });
    }
});


/*
===========================================================
POST /api/exams/:id/start

Start exam for logged-in student
===========================================================
*/

router.post("/:id/start", authMiddleware, async (req, res) => {
    try {
        const examId = req.params.id;

        // NEVER take student_id from request body.
        const studentId = req.user.id;

        const examResult = await db.query(
            `
            SELECT
                id,
                title,
                duration,
                start_time,
                end_time
            FROM exams
            WHERE id = $1
            `,
            [examId]
        );

        if (examResult.rows.length === 0) {
            return res.status(404).json({
                message: "Exam not found"
            });
        }

        const exam = examResult.rows[0];

        // Check exam start time
        if (
            exam.start_time &&
            new Date() < new Date(exam.start_time)
        ) {
            return res.status(400).json({
                message: "Exam has not started yet"
            });
        }

        // Check exam end time
        if (
            exam.end_time &&
            new Date() > new Date(exam.end_time)
        ) {
            return res.status(400).json({
                message: "Exam has already ended"
            });
        }

        // Check if student already has an active attempt
        const existingAttempt = await db.query(
            `
            SELECT *
            FROM attempts
            WHERE student_id = $1
              AND exam_id = $2
              AND status = 'in_progress'
            ORDER BY id DESC
            LIMIT 1
            `,
            [studentId, examId]
        );

        if (existingAttempt.rows.length > 0) {
            return res.json({
                message: "Existing attempt resumed",
                attempt: existingAttempt.rows[0]
            });
        }

        // Create new attempt
        const attemptResult = await db.query(
            `
            INSERT INTO attempts
                (student_id, exam_id, started_at, status)
            VALUES
                ($1, $2, NOW(), 'in_progress')
            RETURNING *
            `,
            [studentId, examId]
        );

        res.status(201).json({
            message: "Exam started successfully",
            attempt: attemptResult.rows[0]
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to start exam"
        });
    }
});


/*
===========================================================
POST /api/exams/attempt/:attemptId/answer

Save/update student's answer

Student can ONLY modify their own attempt.
===========================================================
*/

router.post(
    "/attempt/:attemptId/answer",
    authMiddleware,
    async (req, res) => {

        try {
            const attemptId = req.params.attemptId;

            const { question_id, answer } = req.body;

            const studentId = req.user.id;

            if (!question_id) {
                return res.status(400).json({
                    message: "question_id is required"
                });
            }

            /*
                Verify:

                1. Attempt belongs to logged-in student
                2. Attempt is still in progress
                3. Get exam duration
            */

            const attemptResult = await db.query(
                `
                SELECT
                    a.id,
                    a.student_id,
                    a.exam_id,
                    a.status,
                    a.started_at,
                    e.duration
                FROM attempts a
                JOIN exams e
                    ON a.exam_id = e.id
                WHERE
                    a.id = $1
                    AND a.student_id = $2
                `,
                [attemptId, studentId]
            );

            if (attemptResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Attempt not found"
                });
            }

            const attempt = attemptResult.rows[0];

            if (attempt.status !== "in_progress") {
                return res.status(400).json({
                    message: "Exam is no longer in progress"
                });
            }

            /*
                Verify that question belongs to
                the same exam.
            */

            const questionResult = await db.query(
                `
                SELECT id
                FROM questions
                WHERE id = $1
                  AND exam_id = $2
                `,
                [question_id, attempt.exam_id]
            );

            if (questionResult.rows.length === 0) {
                return res.status(400).json({
                    message: "Question does not belong to this exam"
                });
            }

            /*
                Server-side time validation
            */

            const startedAt = new Date(attempt.started_at);

            const expiryTime =
                startedAt.getTime() +
                Number(attempt.duration) * 60 * 1000;

            if (Date.now() >= expiryTime) {

                await db.query(
                    `
                    UPDATE attempts
                    SET
                        status = 'auto_submitted',
                        submitted_at = NOW()
                    WHERE id = $1
                      AND student_id = $2
                      AND status = 'in_progress'
                    `,
                    [attemptId, studentId]
                );

                return res.status(400).json({
                    message: "Time expired. Exam automatically submitted."
                });
            }

            /*
                Check whether answer already exists
            */

            const existingAnswer = await db.query(
                `
                SELECT id
                FROM answers
                WHERE attempt_id = $1
                  AND question_id = $2
                `,
                [attemptId, question_id]
            );

            if (existingAnswer.rows.length > 0) {

                await db.query(
                    `
                    UPDATE answers
                    SET answer = $1
                    WHERE attempt_id = $2
                      AND question_id = $3
                    `,
                    [answer || null, attemptId, question_id]
                );

            } else {

                await db.query(
                    `
                    INSERT INTO answers
                        (
                            attempt_id,
                            question_id,
                            answer,
                            marks_obtained
                        )
                    VALUES
                        ($1, $2, $3, 0)
                    `,
                    [
                        attemptId,
                        question_id,
                        answer || null
                    ]
                );
            }

            res.json({
                message: "Answer saved successfully"
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                message: "Failed to save answer"
            });
        }
    }
);


/*
===========================================================
GET /api/exams/attempt/:attemptId

Get student's own attempt
===========================================================
*/

router.get(
    "/attempt/:attemptId",
    authMiddleware,
    async (req, res) => {

        try {
            const attemptId = req.params.attemptId;

            const studentId = req.user.id;

            const result = await db.query(
                `
                SELECT
                    a.id,
                    a.student_id,
                    a.exam_id,
                    a.started_at,
                    a.submitted_at,
                    a.score,
                    a.status,
                    e.title,
                    e.duration
                FROM attempts a
                JOIN exams e
                    ON a.exam_id = e.id
                WHERE
                    a.id = $1
                    AND a.student_id = $2
                `,
                [attemptId, studentId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Attempt not found"
                });
            }

            const attempt = result.rows[0];

            let remainingSeconds = 0;

            if (attempt.status === "in_progress") {

                const startedAt =
                    new Date(attempt.started_at);

                const expiryTime =
                    startedAt.getTime() +
                    Number(attempt.duration) * 60 * 1000;

                remainingSeconds = Math.max(
                    0,
                    Math.floor(
                        (expiryTime - Date.now()) / 1000
                    )
                );

                /*
                    Automatically mark expired attempt.
                */

                if (remainingSeconds <= 0) {

                    await db.query(
                        `
                        UPDATE attempts
                        SET
                            status = 'auto_submitted',
                            submitted_at = NOW()
                        WHERE id = $1
                          AND student_id = $2
                          AND status = 'in_progress'
                        `,
                        [attemptId, studentId]
                    );

                    attempt.status = "auto_submitted";
                    attempt.submitted_at = new Date();

                    remainingSeconds = 0;
                }
            }

            res.json({
                attempt,
                remaining_seconds: remainingSeconds
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                message: "Failed to fetch attempt"
            });
        }
    }
);


/*
===========================================================
POST /api/exams/attempt/:attemptId/submit

Submit exam

Also automatically submits if time expired.
===========================================================
*/

router.post(
    "/attempt/:attemptId/submit",
    authMiddleware,
    async (req, res) => {

        const client = await db.connect();

        try {
            const attemptId = req.params.attemptId;

            const studentId = req.user.id;

            await client.query("BEGIN");

            /*
                Lock the attempt row.

                This prevents two simultaneous
                submissions from corrupting the result.
            */

            const attemptResult = await client.query(
                `
                SELECT
                    a.id,
                    a.student_id,
                    a.status,
                    a.started_at,
                    a.exam_id,
                    e.duration
                FROM attempts a
                JOIN exams e
                    ON a.exam_id = e.id
                WHERE
                    a.id = $1
                    AND a.student_id = $2
                FOR UPDATE
                `,
                [attemptId, studentId]
            );

            if (attemptResult.rows.length === 0) {

                await client.query("ROLLBACK");

                return res.status(404).json({
                    message: "Attempt not found"
                });
            }

            const attempt = attemptResult.rows[0];

            if (attempt.status !== "in_progress") {

                await client.query("ROLLBACK");

                return res.status(400).json({
                    message: "Exam has already been submitted",
                    status: attempt.status
                });
            }

            /*
                Check server-side expiry.
            */

            const startedAt =
                new Date(attempt.started_at);

            const expiryTime =
                startedAt.getTime() +
                Number(attempt.duration) * 60 * 1000;

            const timeExpired =
                Date.now() >= expiryTime;

            const finalStatus =
                timeExpired
                    ? "auto_submitted"
                    : "submitted";


            /*
                Calculate MCQ marks.
            */

            await client.query(
                `
                UPDATE answers a
                SET marks_obtained =
                    CASE
                        WHEN LOWER(TRIM(a.answer)) =
                             LOWER(TRIM(q.correct_answer))
                        THEN q.marks
                        ELSE 0
                    END
                FROM questions q
                WHERE
                    a.question_id = q.id
                    AND a.attempt_id = $1
                    AND q.question_type = 'mcq'
                `,
                [attemptId]
            );


            /*
                Calculate total score.
            */

            const scoreResult = await client.query(
                `
                SELECT
                    COALESCE(
                        SUM(marks_obtained),
                        0
                    ) AS score
                FROM answers
                WHERE attempt_id = $1
                `,
                [attemptId]
            );

            const score =
                Number(scoreResult.rows[0].score);


            /*
                Update attempt.
            */

            const updateResult = await client.query(
                `
                UPDATE attempts
                SET
                    score = $1,
                    status = $2,
                    submitted_at = NOW()
                WHERE
                    id = $3
                    AND student_id = $4
                RETURNING *
                `,
                [
                    score,
                    finalStatus,
                    attemptId,
                    studentId
                ]
            );

            await client.query("COMMIT");

            res.json({
                message:
                    finalStatus === "auto_submitted"
                        ? "Time expired. Exam automatically submitted."
                        : "Exam submitted successfully.",

                score,

                status: finalStatus,

                attempt: updateResult.rows[0]
            });

        } catch (error) {

            await client.query("ROLLBACK");

            console.error(error);

            res.status(500).json({
                message: "Failed to submit exam"
            });

        } finally {

            client.release();
        }
    }
);


/*
===========================================================
GET /api/exams/attempt/:attemptId/result

Get student's own result
===========================================================
*/

router.get(
    "/attempt/:attemptId/result",
    authMiddleware,
    async (req, res) => {

        try {
            const attemptId = req.params.attemptId;

            const studentId = req.user.id;

            /*
                Get attempt and verify ownership.
            */

            const attemptResult = await db.query(
                `
                SELECT
                    a.id,
                    a.student_id,
                    a.exam_id,
                    a.started_at,
                    a.submitted_at,
                    a.score,
                    a.status,
                    e.title,
                    e.duration
                FROM attempts a
                JOIN exams e
                    ON a.exam_id = e.id
                WHERE
                    a.id = $1
                    AND a.student_id = $2
                `,
                [attemptId, studentId]
            );

            if (attemptResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Result not found"
                });
            }

            const attempt = attemptResult.rows[0];

            if (
                attempt.status === "in_progress"
            ) {
                return res.status(400).json({
                    message: "Exam has not been submitted yet"
                });
            }


            /*
                Get total marks.
            */

            const totalMarksResult = await db.query(
                `
                SELECT
                    COALESCE(
                        SUM(marks),
                        0
                    ) AS total_marks
                FROM questions
                WHERE exam_id = $1
                `,
                [attempt.exam_id]
            );

            const totalMarks =
                Number(
                    totalMarksResult.rows[0].total_marks
                );

            const score =
                Number(attempt.score || 0);

            const percentage =
                totalMarks > 0
                    ? Number(
                        (
                            (score / totalMarks) * 100
                        ).toFixed(2)
                    )
                    : 0;


            /*
                Return answers.

                IMPORTANT:
                Do NOT return correct_answer.
            */

            const answersResult = await db.query(
                `
                SELECT
                    a.id,
                    a.question_id,
                    a.answer,
                    a.marks_obtained,
                    q.question_text,
                    q.question_type,
                    q.marks
                FROM answers a
                JOIN questions q
                    ON a.question_id = q.id
                WHERE a.attempt_id = $1
                ORDER BY q.id
                `,
                [attemptId]
            );


            res.json({
                exam: {
                    id: attempt.exam_id,
                    title: attempt.title,
                    duration: attempt.duration
                },

                attempt: {
                    id: attempt.id,
                    started_at: attempt.started_at,
                    submitted_at: attempt.submitted_at,
                    status: attempt.status
                },

                result: {
                    score,
                    total_marks: totalMarks,
                    percentage
                },

                answers: answersResult.rows
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to fetch result"
            });
        }
    }
);


/*
===========================================================
POST /api/exam/attempt/:attemptId/violation

Log proctoring violation (tab switch, fullscreen exit, shortcuts, etc.)
===========================================================
*/
router.post(
    "/attempt/:attemptId/violation",
    authMiddleware,
    async (req, res) => {
        try {
            const attemptId = req.params.attemptId;
            const studentId = req.user.id;
            const { type, message, strike } = req.body;

            await db.query(`
                CREATE TABLE IF NOT EXISTS proctor_violations (
                    id SERIAL PRIMARY KEY,
                    attempt_id INTEGER NOT NULL,
                    student_id INTEGER NOT NULL,
                    violation_type VARCHAR(100),
                    details TEXT,
                    strike INTEGER,
                    created_at TIMESTAMP DEFAULT NOW()
                )
            `).catch(() => {});

            await db.query(
                `
                INSERT INTO proctor_violations (attempt_id, student_id, violation_type, details, strike)
                VALUES ($1, $2, $3, $4, $5)
                `,
                [attemptId, studentId, type, message, strike || 1]
            ).catch(() => {});

            res.json({
                success: true,
                message: "Violation logged"
            });
        } catch (error) {
            console.error("Proctor violation logging error:", error);
            res.status(500).json({
                message: "Failed to log proctor violation"
            });
        }
    }
);

module.exports = router;