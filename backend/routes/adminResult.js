const express = require("express");
const db = require("../db");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const router = express.Router();


/*
===========================================================
GET ALL RESULTS FOR AN EXAM

GET /api/admin/results/exam/:examId

Admin can see:
- Student
- Score
- Total marks
- Percentage
- Status
- Started time
- Submitted time
===========================================================
*/

router.get(
    "/exam/:examId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const examId = req.params.examId;

            /*
                Check exam exists
            */

            const examResult = await db.query(
                `
                SELECT
                    id,
                    title,
                    duration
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

            /*
                Calculate total marks
            */

            const totalMarksResult = await db.query(
                `
                SELECT
                    COALESCE(SUM(marks), 0) AS total_marks
                FROM questions
                WHERE exam_id = $1
                `,
                [examId]
            );

            const totalMarks =
                Number(totalMarksResult.rows[0].total_marks);


            /*
                Get all attempts and students
            */

            const result = await db.query(
                `
                SELECT
                    a.id AS attempt_id,
                    u.id AS student_id,
                    u.name AS student_name,
                    u.email AS student_email,

                    a.started_at,
                    a.submitted_at,
                    a.status,

                    COALESCE(a.score, 0) AS score

                FROM attempts a

                JOIN users u
                    ON a.student_id = u.id

                WHERE a.exam_id = $1

                ORDER BY
                    a.started_at DESC
                `,
                [examId]
            );


            /*
                Add percentage
            */

            const students = result.rows.map((attempt) => {

                const score = Number(attempt.score || 0);

                const percentage =
                    totalMarks > 0
                        ? Number(
                            (
                                (score / totalMarks) * 100
                            ).toFixed(2)
                        )
                        : 0;

                return {
                    attempt_id: attempt.attempt_id,

                    student: {
                        id: attempt.student_id,
                        name: attempt.student_name,
                        email: attempt.student_email
                    },

                    score,

                    total_marks: totalMarks,

                    percentage,

                    status: attempt.status,

                    started_at: attempt.started_at,

                    submitted_at: attempt.submitted_at
                };
            });


            res.json({

                exam: {
                    id: exam.id,
                    title: exam.title,
                    duration: exam.duration
                },

                total_students: students.length,

                students

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to fetch exam results"
            });
        }
    }
);


/*
===========================================================
GET ONE STUDENT'S RESULT

GET /api/admin/results/attempt/:attemptId

Admin can see:
- Student details
- Exam details
- Score
- Percentage
- All answers
- Marks obtained

correct_answer is included here because
this endpoint is ADMIN ONLY.
===========================================================
*/

router.get(
    "/attempt/:attemptId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const attemptId = req.params.attemptId;

            /*
                Get attempt + student + exam
            */

            const attemptResult = await db.query(
                `
                SELECT
                    a.id AS attempt_id,
                    a.student_id,
                    a.exam_id,
                    a.started_at,
                    a.submitted_at,
                    a.score,
                    a.status,

                    u.name AS student_name,
                    u.email AS student_email,

                    e.title AS exam_title,
                    e.duration

                FROM attempts a

                JOIN users u
                    ON a.student_id = u.id

                JOIN exams e
                    ON a.exam_id = e.id

                WHERE a.id = $1
                `,
                [attemptId]
            );


            if (attemptResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Attempt not found"
                });
            }


            const attempt = attemptResult.rows[0];


            /*
                Get total exam marks
            */

            const totalMarksResult = await db.query(
                `
                SELECT
                    COALESCE(SUM(marks), 0) AS total_marks
                FROM questions
                WHERE exam_id = $1
                `,
                [attempt.exam_id]
            );


            const totalMarks =
                Number(totalMarksResult.rows[0].total_marks);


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
                Get every question and answer.

                LEFT JOIN means even unanswered
                questions will be returned.
            */

            const answersResult = await db.query(
                `
                SELECT
                    q.id AS question_id,
                    q.question_text,
                    q.question_type,

                    q.option_a,
                    q.option_b,
                    q.option_c,
                    q.option_d,

                    q.correct_answer,
                    q.marks AS question_marks,

                    a.answer,
                    COALESCE(a.marks_obtained, 0)
                        AS marks_obtained

                FROM questions q

                LEFT JOIN answers a
                    ON a.question_id = q.id
                    AND a.attempt_id = $1

                WHERE q.exam_id = $2

                ORDER BY q.id
                `,
                [
                    attemptId,
                    attempt.exam_id
                ]
            );


            res.json({

                student: {
                    id: attempt.student_id,
                    name: attempt.student_name,
                    email: attempt.student_email
                },

                exam: {
                    id: attempt.exam_id,
                    title: attempt.exam_title,
                    duration: attempt.duration
                },

                attempt: {
                    id: attempt.attempt_id,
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
                message: "Failed to fetch student result"
            });
        }
    }
);


/*
===========================================================
GET ALL STUDENT RESULTS

GET /api/admin/results

Useful for admin dashboard.

Shows every attempt from every exam.
===========================================================
*/

router.get(
    "/",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const result = await db.query(
                `
                SELECT
                    a.id AS attempt_id,

                    u.id AS student_id,
                    u.name AS student_name,
                    u.email AS student_email,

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
                    ) AS total_marks

                FROM attempts a

                JOIN users u
                    ON a.student_id = u.id

                JOIN exams e
                    ON a.exam_id = e.id

                ORDER BY
                    a.started_at DESC
                `
            );


            const results = result.rows.map((row) => {

                const score =
                    Number(row.score || 0);

                const totalMarks =
                    Number(row.total_marks || 0);

                const percentage =
                    totalMarks > 0
                        ? Number(
                            (
                                (score / totalMarks) * 100
                            ).toFixed(2)
                        )
                        : 0;

                return {

                    attempt_id: row.attempt_id,

                    student: {
                        id: row.student_id,
                        name: row.student_name,
                        email: row.student_email
                    },

                    exam: {
                        id: row.exam_id,
                        title: row.exam_title
                    },

                    score,

                    total_marks: totalMarks,

                    percentage,

                    status: row.status,

                    started_at: row.started_at,

                    submitted_at: row.submitted_at

                };
            });


            res.json({
                total_results: results.length,
                results
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to fetch results"
            });
        }
    }
);


module.exports = router;