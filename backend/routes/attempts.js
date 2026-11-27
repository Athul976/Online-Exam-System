const express = require("express");

const db = require("../db");
const authenticateToken = require("../middleware/auth");

const router = express.Router();


// ======================================
// START EXAM
// ======================================

router.post("/start", authenticateToken, async (req, res) => {

    try {

        const studentId = req.user.id;

        const {
            examId
        } = req.body;

        if (!examId) {
            return res.status(400).json({
                message: "Exam ID is required"
            });
        }


        // Check exam exists

        const [exams] = await db.execute(
            "SELECT * FROM exams WHERE id = ?",
            [examId]
        );

        if (exams.length === 0) {
            return res.status(404).json({
                message: "Exam not found"
            });
        }


        // Check existing active attempt

        const [existing] = await db.execute(
            `
            SELECT *
            FROM attempts
            WHERE student_id = ?
            AND exam_id = ?
            AND status = 'in_progress'
            `,
            [
                studentId,
                examId
            ]
        );


        if (existing.length > 0) {

            return res.json({
                message: "Existing attempt found",
                attempt: existing[0]
            });
        }


        // Create new attempt

        const [result] = await db.execute(
            `
            INSERT INTO attempts
            (student_id, exam_id, started_at, status)
            VALUES (?, ?, NOW(), 'in_progress')
            `,
            [
                studentId,
                examId
            ]
        );


        const [attempt] = await db.execute(
            `
            SELECT *
            FROM attempts
            WHERE id = ?
            `,
            [result.insertId]
        );


        res.status(201).json({
            message: "Exam started",
            attempt: attempt[0]
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: "Failed to start exam"
        });
    }
});


// ======================================
// SAVE ANSWER
// ======================================

router.post(
    "/:attemptId/answer",
    authenticateToken,
    async (req, res) => {

        try {

            const attemptId =
                req.params.attemptId;

            const {
                questionId,
                answer
            } = req.body;


            // Verify attempt belongs to student

            const [attempts] = await db.execute(
                `
                SELECT *
                FROM attempts
                WHERE id = ?
                AND student_id = ?
                `,
                [
                    attemptId,
                    req.user.id
                ]
            );


            if (attempts.length === 0) {

                return res.status(404).json({
                    message: "Attempt not found"
                });
            }


            const attempt = attempts[0];


            if (attempt.status !== "in_progress") {

                return res.status(400).json({
                    message: "Exam already submitted"
                });
            }


            // Check whether answer already exists

            const [existing] = await db.execute(
                `
                SELECT id
                FROM answers
                WHERE attempt_id = ?
                AND question_id = ?
                `,
                [
                    attemptId,
                    questionId
                ]
            );


            if (existing.length > 0) {

                await db.execute(
                    `
                    UPDATE answers
                    SET answer = ?
                    WHERE attempt_id = ?
                    AND question_id = ?
                    `,
                    [
                        answer,
                        attemptId,
                        questionId
                    ]
                );

            } else {

                await db.execute(
                    `
                    INSERT INTO answers
                    (attempt_id, question_id, answer)
                    VALUES (?, ?, ?)
                    `,
                    [
                        attemptId,
                        questionId,
                        answer
                    ]
                );
            }


            res.json({
                message: "Answer saved"
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to save answer"
            });
        }
    }
);


// ======================================
// SUBMIT EXAM
// ======================================

router.post(
    "/:attemptId/submit",
    authenticateToken,
    async (req, res) => {

        try {

            const attemptId =
                req.params.attemptId;


            // Get attempt

            const [attempts] = await db.execute(
                `
                SELECT *
                FROM attempts
                WHERE id = ?
                AND student_id = ?
                `,
                [
                    attemptId,
                    req.user.id
                ]
            );


            if (attempts.length === 0) {

                return res.status(404).json({
                    message: "Attempt not found"
                });
            }


            const attempt = attempts[0];


            if (attempt.status !== "in_progress") {

                return res.status(400).json({
                    message: "Exam already submitted"
                });
            }


            // Get answers + correct answers

            const [answers] = await db.execute(
                `
                SELECT
                    a.id AS answer_id,
                    a.answer,
                    q.correct_answer,
                    q.marks,
                    q.question_type

                FROM answers a

                INNER JOIN questions q
                    ON a.question_id = q.id

                WHERE a.attempt_id = ?
                `,
                [attemptId]
            );


            let score = 0;


            // Evaluate MCQ questions

            for (const answer of answers) {

                let marksObtained = 0;


                if (
                    answer.question_type === "mcq" &&
                    answer.answer &&
                    answer.correct_answer &&
                    answer.answer.trim().toLowerCase() ===
                    answer.correct_answer.trim().toLowerCase()
                ) {

                    marksObtained =
                        answer.marks;
                }


                await db.execute(
                    `
                    UPDATE answers
                    SET marks_obtained = ?
                    WHERE id = ?
                    `,
                    [
                        marksObtained,
                        answer.answer_id
                    ]
                );


                score += marksObtained;
            }


            // Submit attempt

            await db.execute(
                `
                UPDATE attempts
                SET
                    score = ?,
                    submitted_at = NOW(),
                    status = 'submitted'
                WHERE id = ?
                `,
                [
                    score,
                    attemptId
                ]
            );


            res.json({

                message: "Exam submitted successfully",

                score,

                attemptId

            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to submit exam"
            });
        }
    }
);


// ======================================
// GET RESULT
// ======================================

router.get(
    "/:attemptId/result",
    authenticateToken,
    async (req, res) => {

        try {

            const attemptId =
                req.params.attemptId;


            const [results] = await db.execute(
                `
                SELECT

                    a.id,
                    a.score,
                    a.status,
                    a.started_at,
                    a.submitted_at,

                    e.title,
                    e.duration

                FROM attempts a

                INNER JOIN exams e
                    ON a.exam_id = e.id

                WHERE
                    a.id = ?
                    AND a.student_id = ?
                `,
                [
                    attemptId,
                    req.user.id
                ]
            );


            if (results.length === 0) {

                return res.status(404).json({
                    message: "Result not found"
                });
            }


            res.json(results[0]);

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to retrieve result"
            });
        }
    }
);


module.exports = router;