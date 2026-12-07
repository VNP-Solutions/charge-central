const mongoose = require('mongoose');

// One "charge in bulk" download: which transactions went to which processor.
// Lets the member download the same file again if the browser lost it.
const chargeExportSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        user_name: String,
        processor: { type: mongoose.Schema.Types.ObjectId, ref: 'Processor' },
        processor_name: String,
        records: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ChargeRecord' }],
        count: Number,
        file_name: String,
        scope_label: String,
    },
    { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

module.exports = mongoose.model('ChargeExport', chargeExportSchema);
