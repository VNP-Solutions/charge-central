const mongoose = require('mongoose');

// One column of a processor's child template, in sheet order. `field` is the
// master-template field it is filled from; '' leaves the column blank.
const columnSchema = new mongoose.Schema(
    {
        header: { type: String, default: '' },
        field: { type: String, default: '' },
    },
    { _id: false }
);

// A payment processor and the child template its bulk charge file uses.
const processorSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        name_key: { type: String, required: true, unique: true, index: true },
        builtin: { type: Boolean, default: false },
        active: { type: Boolean, default: true },
        sheet_name: { type: String, default: '' },
        // Column header for this processor in the Processor DB file
        // (e.g. "Kurv Pay"). Defaults to the name.
        db_column: { type: String, default: '' },
        columns: { type: [columnSchema], default: [] },
        // Output formats for the processor's file.
        expiry_format: { type: String, enum: ['MM/YYYY', 'MM/YY', 'MMYY', 'YYYY-MM', 'MM-YYYY'], default: 'MM/YYYY' },
        date_format: { type: String, enum: ['MM/DD/YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY'], default: 'MM/DD/YYYY' },
        card_format: { type: String, enum: ['digits', 'spaced', 'raw'], default: 'digits' },
        // Column in the file the processor sends back that carries each
        // charge's result (optional — the reconcile step can also detect it).
        result_header: { type: String, default: '' },
        color: { type: String, default: '' },
        template_file_name: String,
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('Processor', processorSchema);
