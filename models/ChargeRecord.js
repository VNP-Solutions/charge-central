const mongoose = require('mongoose');
const { BUILTIN_COLUMNS } = require('../services/chargeTemplate');

// One entry in a transaction's audit trail.
//   created | status | assignment | export | attachment | edit
const historyEntrySchema = new mongoose.Schema(
    {
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        by_name: String,
        type: { type: String, enum: ['status', 'assignment', 'created', 'attachment', 'export'] },
        from: String,
        to: String,
        auto: { type: Boolean, default: false },
        note: String,
    },
    { _id: false }
);

const attachmentSchema = new mongoose.Schema({
    name: String,
    size: Number,
    mime_type: String,
    is_image: { type: Boolean, default: false },
    s3_key: String,
    uploaded_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploaded_by_name: String,
    uploaded_at: { type: Date, default: Date.now },
});

// Fields that are filtered/sorted/grouped on often enough to index.
const INDEXED = new Set([
    'ota', 'ota_id', 'portfolio', 'property_name', 'reservation_id', 'status',
    'currency', 'processor', 'check_in', 'check_out', 'verdict',
]);

const TYPE_MAP = {
    number: Number,
    integer: Number,
    currency: Number,
    percent: Number,
    date: Date,
    datetime: Date,
    boolean: Boolean,
};

// Every built-in master-template column becomes a field (see
// services/chargeTemplate.js). Custom fields added in Settings are stored too —
// the schema is not strict — and the app coerces them itself.
const templateFields = {};
for (const col of BUILTIN_COLUMNS) {
    templateFields[col.field] = { type: TYPE_MAP[col.type] || String };
    if (INDEXED.has(col.field)) templateFields[col.field].index = true;
}

// A single transaction to charge, parsed from an uploaded master batch.
const chargeRecordSchema = new mongoose.Schema(
    {
        file_id: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile', required: true, index: true },
        file_name: String,
        row_number: Number,
        // When the row entered the system — drives the period tabs.
        reported_date: { type: Date, index: true },

        ...templateFields,

        // ===== Workflow =====
        assignee: { type: String, index: true },
        assigned_to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        assigned_at: Date,
        // Stamped on every status change; manually overridable.
        action_date: { type: Date, index: true },

        // ===== Charging =====
        sent_to_processor_at: { type: Date, index: true },
        sent_to_processor_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        charged_at: { type: Date, index: true },
        charged_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        charged_by_name: String,
        // 'bulk' (processor file) | 'individual' (guided run)
        charge_method: { type: String, index: true },
        // Raw result text read back from the processor file.
        processor_response: String,

        // History = the archive: Success or Declined rows an admin exported
        // ("Export & send to History" / "Export & archive") or sent to Comms.
        archived_at: { type: Date, default: null, index: true },
        archived_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        archived_by_name: String,
        // Set by "Send to Comms & archive" (Declined → Comms Utility).
        sent_to_comms_at: { type: Date, default: null, index: true },
        sent_to_comms_by_name: String,
        comms_batch_id: String,
        comms_batch_name: String,

        // Columns in the uploaded file that are not part of the master template.
        extra: { type: mongoose.Schema.Types.Mixed },

        attachments: { type: [attachmentSchema], select: false },
        status_history: { type: [historyEntrySchema], default: [] },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: true, strict: false }
);

chargeRecordSchema.index({ assigned_to: 1, status: 1 });
chargeRecordSchema.index({ status: 1, charged_at: -1 });

module.exports = mongoose.model('ChargeRecord', chargeRecordSchema);
