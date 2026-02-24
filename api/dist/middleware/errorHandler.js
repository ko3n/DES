// Basic error handler to keep responses consistent.
export function errorHandler(err, _, res, __) {
    console.error(err);
    res.status(500).json({
        message: err.message || "Unexpected server error",
    });
}
