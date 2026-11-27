const express = require("express");
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const router = express.Router();

/*
    GET /api/student/dashboard

    Returns:
    - Available exams
    - Student's previous attempts
*/

router.get(
    "/dashboard",
    authMiddleware,
    roleMiddleware("student"),
    async (req, res) => {
        try {
            const studentId = req.user.id;

            /*
                Get available exams
            */

            const examsResult = await db.query(
                `
                SELECT
                    e.id,
                    e.title,
                    e.description,
                    e.duration,
                    e.start_time,
                    e.end_time,

                    COUNT(q.id)::INTEGER AS total_questions,

                    COALESCE(SUM(q.marks), 0)::INTEGER AS total_marks

                FROM exams e

                LEFT JOIN questions q
                    ON q.exam_id = e.id

                WHERE
                    (
                        e.start_time IS NULL
                        OR e.start_time <= CURRENT_TIMESTAMP
                    )
                    AND
                    (
                        e.end_time IS NULL
                        OR e.end_time >= CURRENT_TIMESTAMP
                    )

                GROUP BY
                    e.id,
                    e.title,
                    e.description,
                    e.duration,
                    e.start_time,
                    e.end_time

                ORDER BY e.start_time ASC NULLS LAST
                `
            );

            /*
                Get this student's attempts only
            */

            const attemptsResult = await db.query(
                `
                SELECT
                    a.id AS attempt_id,
                    a.exam_id,
                    e.title AS exam_title,
                    a.started_at,
                    a.submitted_at,
                    a.score,
                    a.status,

                    COALESCE(
                        (
                            SELECT SUM(q.marks)
                            FROM questions q
                            WHERE q.exam_id = a.exam_id
                        ),
                        0
                    )::INTEGER AS total_marks

                FROM attempts a

                INNER JOIN exams e
                    ON e.id = a.exam_id

                WHERE a.student_id = $1

                ORDER BY a.started_at DESC
                `,
                [studentId]
            );

            /*
                Calculate percentage
            */

            const attempts = attemptsResult.rows.map((attempt) => {
                const totalMarks = Number(attempt.total_marks);
                const score = Number(attempt.score);

                const percentage =
                    totalMarks > 0
                        ? Number(((score / totalMarks) * 100).toFixed(2))
                        : 0;

                return {
                    attempt_id: attempt.attempt_id,
                    exam_id: attempt.exam_id,
                    exam_title: attempt.exam_title,
                    started_at: attempt.started_at,
                    submitted_at: attempt.submitted_at,
                    score,
                    total_marks: totalMarks,
                    percentage,
                    status: attempt.status
                };
            });

            res.json({
                student: {
                    id: req.user.id,
                    email: req.user.email
                },

                available_exams: examsResult.rows,

                attempts
            });

        } catch (error) {
            console.error("Student dashboard error:", error);

            res.status(500).json({
                message: "Failed to load student dashboard"
            });
        }
    }
);


/*
    GET /api/student/exams

    Returns exams with the student's attempt status.
*/

router.get(
    "/exams",
    authMiddleware,
    roleMiddleware("student"),
    async (req, res) => {
        try {
            const studentId = req.user.id;

            const result = await db.query(
                `
                SELECT
                    e.id,
                    e.title,
                    e.description,
                    e.duration,
                    e.start_time,
                    e.end_time,

                    COUNT(q.id)::INTEGER AS total_questions,

                    COALESCE(SUM(q.marks), 0)::INTEGER AS total_marks,

                    a.id AS attempt_id,
                    a.status AS attempt_status,
                    a.score AS attempt_score,
                    a.started_at,
                    a.submitted_at

                FROM exams e

                LEFT JOIN questions q
                    ON q.exam_id = e.id

                LEFT JOIN attempts a
                    ON a.exam_id = e.id
                    AND a.student_id = $1

                WHERE
                    (
                        e.start_time IS NULL
                        OR e.start_time <= CURRENT_TIMESTAMP
                    )
                    AND
                    (
                        e.end_time IS NULL
                        OR e.end_time >= CURRENT_TIMESTAMP
                    )

                GROUP BY
                    e.id,
                    e.title,
                    e.description,
                    e.duration,
                    e.start_time,
                    e.end_time,
                    a.id,
                    a.status,
                    a.score,
                    a.started_at,
                    a.submitted_at

                ORDER BY e.start_time ASC NULLS LAST
                `,
                [studentId]
            );

            const exams = result.rows.map((exam) => {
                const totalMarks = Number(exam.total_marks);
                const score =
                    exam.attempt_score !== null
                        ? Number(exam.attempt_score)
                        : null;

                const percentage =
                    score !== null && totalMarks > 0
                        ? Number(((score / totalMarks) * 100).toFixed(2))
                        : null;

                return {
                    id: exam.id,
                    title: exam.title,
                    description: exam.description,
                    duration: exam.duration,
                    start_time: exam.start_time,
                    end_time: exam.end_time,
                    total_questions: Number(exam.total_questions),
                    total_marks: totalMarks,

                    attempt: exam.attempt_id
                        ? {
                            attempt_id: exam.attempt_id,
                            status: exam.attempt_status,
                            score,
                            percentage,
                            started_at: exam.started_at,
                            submitted_at: exam.submitted_at
                        }
                        : null
                };
            });

            res.json({
                exams
            });

        } catch (error) {
            console.error("Student exams error:", error);

            res.status(500).json({
                message: "Failed to load exams"
            });
        }
    }
);


/*
    GET /api/student/results

    Returns only this student's submitted results.
*/

router.get(
    "/results",
    authMiddleware,
    roleMiddleware("student"),
    async (req, res) => {
        try {
            const studentId = req.user.id;

            const result = await db.query(
                `
                SELECT
                    a.id AS attempt_id,
                    e.id AS exam_id,
                    e.title AS exam_title,
                    a.score,
                    a.status,
                    a.started_at,
                    a.submitted_at,

                    COALESCE(
                        (
                            SELECT SUM(q.marks)
                            FROM questions q
                            WHERE q.exam_id = e.id
                        ),
                        0
                    )::INTEGER AS total_marks

                FROM attempts a

                INNER JOIN exams e
                    ON e.id = a.exam_id

                WHERE
                    a.student_id = $1
                    AND a.status IN ('submitted', 'auto_submitted')

                ORDER BY a.submitted_at DESC
                `,
                [studentId]
            );

            const results = result.rows.map((row) => {
                const score = Number(row.score);
                const totalMarks = Number(row.total_marks);

                const percentage =
                    totalMarks > 0
                        ? Number(((score / totalMarks) * 100).toFixed(2))
                        : 0;

                return {
                    attempt_id: row.attempt_id,
                    exam_id: row.exam_id,
                    exam_title: row.exam_title,
                    score,
                    total_marks: totalMarks,
                    percentage,
                    status: row.status,
                    started_at: row.started_at,
                    submitted_at: row.submitted_at
                };
            });

            res.json({
                results
            });

        } catch (error) {
            console.error("Student results error:", error);

            res.status(500).json({
                message: "Failed to load results"
            });
        }
    }
);

module.exports = router;