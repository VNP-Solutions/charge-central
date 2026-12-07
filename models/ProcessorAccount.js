const mongoose = require('mongoose');

// One property in the Processor DB: which processors have a merchant account
// for it. Transactions are matched on OTA ID → Property Identifier (or the
// Hotel ID), see services/processorDbService.js.
//   statuses  { <processor key>: 'Active' | 'Requested' | 'Closed' | '' }
//             '' = not created. Keys are slugs of the file's column headers
//             ("Kurv Pay" → kurv_pay), matched to Settings → Processors.
const processorAccountSchema = new mongoose.Schema(
    {
        source: String,
        hotel_id: { type: String, index: true },
        property_identifier: { type: String, index: true },
        booking_id: String,
        agoda_id: String,
        property_name: String,
        descriptor: String,
        street: String,
        city: String,
        state: String,
        zip: String,
        country: String,
        website: String,
        lookup_key: String,
        statuses: { type: mongoose.Schema.Types.Mixed, default: {} },
        // Processor keys with status Active (for fast filtering).
        active: { type: [String], default: [], index: true },
        // Values a transaction's OTA ID can match.
        match_keys: { type: [String], default: [], index: true },
        extra: mongoose.Schema.Types.Mixed,
        row_number: Number,
        updated_by_name: String,
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);

module.exports = mongoose.model('ProcessorAccount', processorAccountSchema);
