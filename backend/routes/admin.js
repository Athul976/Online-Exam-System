const express = require("express");
const db = require("../db");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const router = express.Router();


/*
===========================================================
CREATE EXAM
POST /api/admin/exams
===========================================================
*/

router.post(
    "/exams",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {
            const {
                title,
                description,
                duration,
                start_time,
                end_time
            } = req.body;

            if (!title || !duration) {
                return res.status(400).json({
                    message: "Title and duration are required"
                });
            }

            if (Number(duration) <= 0) {
                return res.status(400).json({
                    message: "Duration must be greater than 0"
                });
            }

            if (
                start_time &&
                end_time &&
                new Date(start_time) >= new Date(end_time)
            ) {
                return res.status(400).json({
                    message: "End time must be after start time"
                });
            }

            const result = await db.query(
                `
                INSERT INTO exams
                (
                    title,
                    description,
                    duration,
                    start_time,
                    end_time
                )
                VALUES
                ($1, $2, $3, $4, $5)
                RETURNING *
                `,
                [
                    title,
                    description || null,
                    duration,
                    start_time || null,
                    end_time || null
                ]
            );

            res.status(201).json({
                message: "Exam created successfully",
                exam: result.rows[0]
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to create exam"
            });
        }
    }
);


/*
===========================================================
GET ALL EXAMS
GET /api/admin/exams
===========================================================
*/

router.get(
    "/exams",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const result = await db.query(
                `
                SELECT
                    e.id,
                    e.title,
                    e.description,
                    e.duration,
                    e.start_time,
                    e.end_time,
                    e.created_at,
                    COUNT(q.id)::INTEGER AS question_count
                FROM exams e
                LEFT JOIN questions q
                    ON e.id = q.exam_id
                GROUP BY e.id
                ORDER BY e.id DESC
                `
            );

            res.json(result.rows);

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to fetch exams"
            });
        }
    }
);


/*
===========================================================
UPDATE EXAM
PUT /api/admin/exams/:id
===========================================================
*/

router.put(
    "/exams/:id",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const examId = req.params.id;

            const {
                title,
                description,
                duration,
                start_time,
                end_time
            } = req.body;

            if (!title || !duration) {
                return res.status(400).json({
                    message: "Title and duration are required"
                });
            }

            if (Number(duration) <= 0) {
                return res.status(400).json({
                    message: "Duration must be greater than 0"
                });
            }

            if (
                start_time &&
                end_time &&
                new Date(start_time) >= new Date(end_time)
            ) {
                return res.status(400).json({
                    message: "End time must be after start time"
                });
            }

            const result = await db.query(
                `
                UPDATE exams
                SET
                    title = $1,
                    description = $2,
                    duration = $3,
                    start_time = $4,
                    end_time = $5
                WHERE id = $6
                RETURNING *
                `,
                [
                    title,
                    description || null,
                    duration,
                    start_time || null,
                    end_time || null,
                    examId
                ]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Exam not found"
                });
            }

            res.json({
                message: "Exam updated successfully",
                exam: result.rows[0]
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to update exam"
            });
        }
    }
);


/*
===========================================================
DELETE EXAM
DELETE /api/admin/exams/:id
===========================================================
*/

router.delete(
    "/exams/:id",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const examId = req.params.id;

            const result = await db.query(
                `
                DELETE FROM exams
                WHERE id = $1
                RETURNING id, title
                `,
                [examId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Exam not found"
                });
            }

            res.json({
                message: "Exam deleted successfully",
                exam: result.rows[0]
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to delete exam"
            });
        }
    }
);


/*
===========================================================
ADD QUESTION
POST /api/admin/exams/:examId/questions
===========================================================
*/

router.post(
    "/exams/:examId/questions",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const examId = req.params.examId;

            const {
                question_text,
                question_type,
                option_a,
                option_b,
                option_c,
                option_d,
                correct_answer,
                marks
            } = req.body;

            if (!question_text) {
                return res.status(400).json({
                    message: "Question text is required"
                });
            }

            const type = question_type || "mcq";

            if (!["mcq", "descriptive"].includes(type)) {
                return res.status(400).json({
                    message:
                        "question_type must be mcq or descriptive"
                });
            }

            if (!marks || Number(marks) <= 0) {
                return res.status(400).json({
                    message: "Marks must be greater than 0"
                });
            }

            if (type === "mcq") {

                if (
                    !option_a ||
                    !option_b ||
                    !option_c ||
                    !option_d ||
                    !correct_answer
                ) {
                    return res.status(400).json({
                        message:
                            "MCQ requires all options and correct answer"
                    });
                }

                const validAnswers = [
                    option_a,
                    option_b,
                    option_c,
                    option_d
                ];

                if (!validAnswers.includes(correct_answer)) {
                    return res.status(400).json({
                        message:
                            "Correct answer must match one of the options"
                    });
                }
            }

            /*
                Check exam exists
            */

            const examResult = await db.query(
                `
                SELECT id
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

            const result = await db.query(
                `
                INSERT INTO questions
                (
                    exam_id,
                    question_text,
                    question_type,
                    option_a,
                    option_b,
                    option_c,
                    option_d,
                    correct_answer,
                    marks
                )
                VALUES
                ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                RETURNING
                    id,
                    exam_id,
                    question_text,
                    question_type,
                    option_a,
                    option_b,
                    option_c,
                    option_d,
                    correct_answer,
                    marks
                `,
                [
                    examId,
                    question_text,
                    type,
                    type === "mcq" ? option_a : null,
                    type === "mcq" ? option_b : null,
                    type === "mcq" ? option_c : null,
                    type === "mcq" ? option_d : null,
                    type === "mcq" ? correct_answer : null,
                    marks
                ]
            );

            res.status(201).json({
                message: "Question added successfully",
                question: result.rows[0]
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to add question"
            });
        }
    }
);


/*
===========================================================
GET QUESTIONS FOR ADMIN
GET /api/admin/exams/:examId/questions
===========================================================
*/

router.get(
    "/exams/:examId/questions",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const examId = req.params.examId;

            const result = await db.query(
                `
                SELECT
                    id,
                    exam_id,
                    question_text,
                    question_type,
                    option_a,
                    option_b,
                    option_c,
                    option_d,
                    correct_answer,
                    marks
                FROM questions
                WHERE exam_id = $1
                ORDER BY id
                `,
                [examId]
            );

            res.json(result.rows);

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to fetch questions"
            });
        }
    }
);


/*
===========================================================
UPDATE QUESTION
PUT /api/admin/questions/:id
===========================================================
*/

router.put(
    "/questions/:id",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const questionId = req.params.id;

            const {
                question_text,
                question_type,
                option_a,
                option_b,
                option_c,
                option_d,
                correct_answer,
                marks
            } = req.body;

            if (!question_text || !marks) {
                return res.status(400).json({
                    message:
                        "Question text and marks are required"
                });
            }

            const type = question_type || "mcq";

            if (!["mcq", "descriptive"].includes(type)) {
                return res.status(400).json({
                    message:
                        "question_type must be mcq or descriptive"
                });
            }

            if (Number(marks) <= 0) {
                return res.status(400).json({
                    message: "Marks must be greater than 0"
                });
            }

            if (type === "mcq") {

                if (
                    !option_a ||
                    !option_b ||
                    !option_c ||
                    !option_d ||
                    !correct_answer
                ) {
                    return res.status(400).json({
                        message:
                            "MCQ requires all options and correct answer"
                    });
                }

                const validAnswers = [
                    option_a,
                    option_b,
                    option_c,
                    option_d
                ];

                if (!validAnswers.includes(correct_answer)) {
                    return res.status(400).json({
                        message:
                            "Correct answer must match one of the options"
                    });
                }
            }

            const result = await db.query(
                `
                UPDATE questions
                SET
                    question_text = $1,
                    question_type = $2,
                    option_a = $3,
                    option_b = $4,
                    option_c = $5,
                    option_d = $6,
                    correct_answer = $7,
                    marks = $8
                WHERE id = $9
                RETURNING *
                `,
                [
                    question_text,
                    type,
                    type === "mcq" ? option_a : null,
                    type === "mcq" ? option_b : null,
                    type === "mcq" ? option_c : null,
                    type === "mcq" ? option_d : null,
                    type === "mcq" ? correct_answer : null,
                    marks,
                    questionId
                ]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Question not found"
                });
            }

            res.json({
                message: "Question updated successfully",
                question: result.rows[0]
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to update question"
            });
        }
    }
);


/*
===========================================================
DELETE QUESTION
DELETE /api/admin/questions/:id
===========================================================
*/

router.delete(
    "/questions/:id",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const questionId = req.params.id;

            const result = await db.query(
                `
                DELETE FROM questions
                WHERE id = $1
                RETURNING id
                `,
                [questionId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Question not found"
                });
            }

            res.json({
                message: "Question deleted successfully"
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to delete question"
            });
        }
    }
);


/*
===========================================================
GET /api/admin/proctor/sessions
Fetch live examinee sessions with proctoring violation counts
===========================================================
*/
router.get(
    "/proctor/sessions",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {
        try {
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

            const result = await db.query(`
                SELECT
                    a.id AS attempt_id,
                    a.student_id,
                    u.name AS student_name,
                    u.email AS student_email,
                    e.id AS exam_id,
                    e.title AS exam_title,
                    e.duration AS exam_duration,
                    a.status,
                    a.started_at,
                    COALESCE(v.violation_count, 0)::INTEGER AS violation_count,
                    v.last_violation_time,
                    v.last_violation_type,
                    v.last_violation_details
                FROM attempts a
                JOIN users u ON a.student_id = u.id
                JOIN exams e ON a.exam_id = e.id
                LEFT JOIN (
                    SELECT
                        attempt_id,
                        COUNT(*) AS violation_count,
                        MAX(created_at) AS last_violation_time,
                        (ARRAY_AGG(violation_type ORDER BY created_at DESC))[1] AS last_violation_type,
                        (ARRAY_AGG(details ORDER BY created_at DESC))[1] AS last_violation_details
                    FROM proctor_violations
                    GROUP BY attempt_id
                ) v ON a.id = v.attempt_id
                ORDER BY a.started_at DESC
                LIMIT 50
            `);

            res.json(result.rows);
        } catch (error) {
            console.error("Proctor sessions error:", error);
            res.status(500).json({ message: "Failed to fetch proctor sessions" });
        }
    }
);

/*
===========================================================
GET /api/admin/proctor/logs/:attemptId
Get detailed proctoring violation log for an attempt
===========================================================
*/
router.get(
    "/proctor/logs/:attemptId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {
        try {
            const attemptId = req.params.attemptId;
            const result = await db.query(
                `
                SELECT id, attempt_id, student_id, violation_type, details, strike, created_at
                FROM proctor_violations
                WHERE attempt_id = $1
                ORDER BY created_at ASC
                `,
                [attemptId]
            );

            res.json(result.rows);
        } catch (error) {
            console.error("Proctor logs error:", error);
            res.status(500).json({ message: "Failed to fetch proctor logs" });
        }
    }
);

/*
===========================================================
POST /api/admin/proctor/terminate/:attemptId
Force-disqualify / terminate an attempt by admin
===========================================================
*/
router.post(
    "/proctor/terminate/:attemptId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {
        try {
            const attemptId = req.params.attemptId;
            const { reason } = req.body;

            await db.query(
                `
                UPDATE attempts
                SET status = 'disqualified', submitted_at = NOW()
                WHERE id = $1
                `,
                [attemptId]
            );

            await db.query(
                `
                INSERT INTO proctor_violations (attempt_id, student_id, violation_type, details, strike)
                SELECT id, student_id, 'manual_termination', $2, 3
                FROM attempts
                WHERE id = $1
                `,
                [attemptId, reason || "Manually terminated by proctor administrator"]
            ).catch(() => {});

            res.json({ success: true, message: "Attempt terminated successfully" });
        } catch (error) {
            console.error("Terminate error:", error);
            res.status(500).json({ message: "Failed to terminate attempt" });
        }
    }
);

module.exports = router;