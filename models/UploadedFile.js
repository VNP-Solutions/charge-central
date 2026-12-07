const mongoose = require('mongoose');

const parseErrorSchema = new mongoose.Schema(
    {
        row: Number,
        message: String,
    },
    { _id: false }
);

// One problem found in a batch, for the Errors & exceptions view.
//   kind  missing_required | missing_column | duplicate_success | duplicate_in_file | row_error | file_error
const issueSchema = new mongoose.Schema(
    {
        row: Number,
        reservation_id: String,
        kind: String,
        fields: [String],
        message: String,
    },
    { _id: false }
);

const uploadedFileSchema = new mongoose.Schema(
    {
        original_name: { type: String, required: true },
        size: Number,
        mime_type: String,
        s3_key: { type: String, required: true },
        s3_url: { type: String, required: true },
        uploaded_by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },
        reported_date: { type: Date, index: true },
        // 'upload' = a parsed batch file; 'manual' = the singleton container that
        // holds manually-added single entries (hidden from the Batches list).
        source: { type: String, enum: ['upload', 'manual'], default: 'upload', index: true },
        template_type: {
            type: String,
            enum: ['MASTER', null],
            default: null,
            index: true,
        },
        status: {
            type: String,
            // rejected = refused at upload (nothing imported); see `issues`.
            enum: ['uploaded', 'processing', 'processed', 'failed', 'deleting', 'rejected'],
            default: 'uploaded',
            index: true,
        },
        delete_step: {
            type: String,
            enum: ['none', 'deleting_s3', 'deleting_data', 'deleting_file'],
            default: 'none',
        },
        // Trash: a trashed batch (and all its cases) is hidden everywhere until
        // restored or permanently deleted from the Trash.
        trashed_at: { type: Date, default: null, index: true },
        trashed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        rows_total: { type: Number, default: 0 },
        rows_processed: { type: Number, default: 0 },
        rows_failed: { type: Number, default: 0 },
        // Rows skipped because their Reservation ID already exists (or repeats
        // in the file). Not part of rows_total.
        rows_duplicate: { type: Number, default: 0 },
        duplicate_ids: { type: [String], default: [] },
        parse_errors: { type: [parseErrorSchema], default: [] },
        // Everything worth a look after an upload: why it was rejected, or
        // which rows were skipped and why.
        issues: { type: [issueSchema], default: [] },
        issue_count: { type: Number, default: 0, index: true },
        rows_in_file: Number,
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('UploadedFile', uploadedFileSchema);