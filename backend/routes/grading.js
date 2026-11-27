const express = require("express");
const db = require("../db");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const router = express.Router();


/*
===========================================================
GET DESCRIPTIVE ANSWERS FOR GRADING

GET /api/admin/grading/attempt/:attemptId
===========================================================
*/

router.get(
    "/attempt/:attemptId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {
            const attemptId = req.params.attemptId;

            const result = await db.query(
                `
                SELECT
                    a.id AS answer_id,
                    a.attempt_id,
                    a.question_id,
                    a.answer,
                    a.marks_obtained,

                    q.question_text,
                    q.question_type,
                    q.marks AS maximum_marks,

                    u.id AS student_id,
                    u.name AS student_name,
                    u.email AS student_email,

                    e.id AS exam_id,
                    e.title AS exam_title

                FROM answers a

                JOIN questions q
                    ON a.question_id = q.id

                JOIN attempts at
                    ON a.attempt_id = at.id

                JOIN users u
                    ON at.student_id = u.id

                JOIN exams e
                    ON at.exam_id = e.id

                WHERE
                    a.attempt_id = $1
                    AND q.question_type = 'descriptive'

                ORDER BY q.id
                `,
                [attemptId]
            );

            res.json({
                attempt_id: attemptId,
                descriptive_answers: result.rows
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to fetch descriptive answers"
            });
        }
    }
);


/*
===========================================================
GRADE DESCRIPTIVE ANSWER

PUT /api/admin/grading/answer/:answerId
===========================================================
*/

router.put(
    "/answer/:answerId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        try {

            const answerId = req.params.answerId;

            const {
                marks_obtained
            } = req.body;

            /*
                Validate marks
            */

            if (
                marks_obtained === undefined ||
                marks_obtained === null
            ) {
                return res.status(400).json({
                    message: "marks_obtained is required"
                });
            }

            if (
                !Number.isInteger(Number(marks_obtained)) ||
                Number(marks_obtained) < 0
            ) {
                return res.status(400).json({
                    message:
                        "marks_obtained must be a non-negative integer"
                });
            }


            /*
                Get answer + maximum marks
            */

            const answerResult = await db.query(
                `
                SELECT
                    a.id,
                    a.attempt_id,
                    a.question_id,
                    q.marks AS maximum_marks,
                    q.question_type
                FROM answers a

                JOIN questions q
                    ON a.question_id = q.id

                WHERE a.id = $1
                `,
                [answerId]
            );


            if (answerResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Answer not found"
                });
            }


            const answer = answerResult.rows[0];

            /*
                Only descriptive questions can be
                manually graded.
            */

            if (answer.question_type !== "descriptive") {
                return res.status(400).json({
                    message:
                        "Only descriptive answers can be manually graded"
                });
            }


            const maximumMarks =
                Number(answer.maximum_marks);

            const obtainedMarks =
                Number(marks_obtained);


            /*
                Prevent marks greater than
                question's maximum marks.
            */

            if (obtainedMarks > maximumMarks) {
                return res.status(400).json({
                    message:
                        `Marks cannot exceed ${maximumMarks}`
                });
            }


            /*
                Update marks
            */

            const updateResult = await db.query(
                `
                UPDATE answers
                SET marks_obtained = $1
                WHERE id = $2
                RETURNING *
                `,
                [
                    obtainedMarks,
                    answerId
                ]
            );


            /*
                Recalculate complete attempt score
            */

            const scoreResult = await db.query(
                `
                SELECT
                    COALESCE(
                        SUM(marks_obtained),
                        0
                    ) AS score
                FROM answers
                WHERE attempt_id = $1
                `,
                [answer.attempt_id]
            );


            const newScore =
                Number(scoreResult.rows[0].score);


            /*
                Update attempt score
            */

            await db.query(
                `
                UPDATE attempts
                SET score = $1
                WHERE id = $2
                `,
                [
                    newScore,
                    answer.attempt_id
                ]
            );


            res.json({
                message: "Answer graded successfully",

                answer: updateResult.rows[0],

                updated_score: newScore
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                message: "Failed to grade answer"
            });
        }
    }
);


/*
===========================================================
GRADE MULTIPLE DESCRIPTIVE ANSWERS

PUT /api/admin/grading/attempt/:attemptId

Body:

{
    "grades": [
        {
            "answer_id": 5,
            "marks_obtained": 4
        },
        {
            "answer_id": 6,
            "marks_obtained": 3
        }
    ]
}

===========================================================
*/

router.put(
    "/attempt/:attemptId",
    authMiddleware,
    roleMiddleware("admin"),
    async (req, res) => {

        const client = await db.connect();

        try {

            const attemptId = req.params.attemptId;

            const { grades } = req.body;


            if (!Array.isArray(grades)) {
                return res.status(400).json({
                    message: "grades must be an array"
                });
            }


            /*
                Check attempt exists
            */

            const attemptResult = await client.query(
                `
                SELECT id
                FROM attempts
                WHERE id = $1
                `,
                [attemptId]
            );


            if (attemptResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Attempt not found"
                });
            }


            await client.query("BEGIN");


            for (const grade of grades) {

                const answerId =
                    grade.answer_id;

                const marksObtained =
                    Number(grade.marks_obtained);


                if (
                    !Number.isInteger(marksObtained) ||
                    marksObtained < 0
                ) {
                    throw new Error(
                        "Invalid marks value"
                    );
                }


                /*
                    Make sure answer belongs
                    to this attempt and is descriptive.
                */

                const answerResult =
                    await client.query(
                        `
                        SELECT
                            a.id,
                            q.marks AS maximum_marks,
                            q.question_type
                        FROM answers a

                        JOIN questions q
                            ON a.question_id = q.id

                        WHERE
                            a.id = $1
                            AND a.attempt_id = $2
                        `,
                        [
                            answerId,
                            attemptId
                        ]
                    );


                if (answerResult.rows.length === 0) {
                    throw new Error(
                        `Answer ${answerId} does not belong to this attempt`
                    );
                }


                const answer =
                    answerResult.rows[0];


                if (
                    answer.question_type !==
                    "descriptive"
                ) {
                    throw new Error(
                        `Answer ${answerId} is not descriptive`
                    );
                }


                const maximumMarks =
                    Number(answer.maximum_marks);


                if (marksObtained > maximumMarks) {
                    throw new Error(
                        `Marks for answer ${answerId} cannot exceed ${maximumMarks}`
                    );
                }


                await client.query(
                    `
                    UPDATE answers
                    SET marks_obtained = $1
                    WHERE id = $2
                    `,
                    [
                        marksObtained,
                        answerId
                    ]
                );
            }


            /*
                Recalculate final score
            */

            const scoreResult =
                await client.query(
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


            await client.query(
                `
                UPDATE attempts
                SET score = $1
                WHERE id = $2
                `,
                [
                    score,
                    attemptId
                ]
            );


            await client.query("COMMIT");


            res.json({
                message:
                    "All answers graded successfully",

                attempt_id: attemptId,

                score
            });


        } catch (error) {

            await client.query("ROLLBACK");

            console.error(error);

            res.status(400).json({
                message: error.message
            });

        } finally {

            client.release();
        }
    }
);


module.exports = router;