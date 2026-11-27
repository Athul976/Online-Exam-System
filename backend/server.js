const express = require("express");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/auth");
const examRoutes = require("./routes/exam");
const attemptRoutes = require("./routes/attempts");
const adminRoutes = require("./routes/admin");
const adminResultRoutes = require("./routes/adminResult");
const gradingRoutes = require("./routes/grading");
const studentRoutes = require("./routes/student");
const app = express();


// ===============================
// MIDDLEWARE
// ===============================

app.use(cors());

app.use(express.json());


// ===============================
// ROUTES
// ===============================

app.use("/api/auth", authRoutes);

app.use("/api/exam", examRoutes);

app.use("/api/attempts", attemptRoutes);

app.use("/api/admin", adminRoutes);
app.use("/api/admin/results", adminResultRoutes);
app.use("/api/admin/grading", gradingRoutes);
app.use("/api/student", studentRoutes);
// ===============================
// TEST ROUTE
// ===============================

app.get("/", (req, res) => {

    res.json({
        message: "Online Examination API is running"
    });

});


// ===============================
// ERROR HANDLER
// ===============================

app.use((err, req, res, next) => {

    console.error(err);

    res.status(500).json({
        message: "Internal server error"
    });

});


// ===============================
// START SERVER
// ===============================

const PORT =
    process.env.PORT || 5000;

app.listen(PORT, () => {

    console.log(
        `Server running on http://localhost:${PORT}`
    );

});