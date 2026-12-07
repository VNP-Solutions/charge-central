/**
 * OpenAPI 3.0 spec for the VNP Charge Central API (served at /api/docs).
 * Keep in sync with routes/ as endpoints are added.
 */
const ok = (description, schema) => ({ description, content: { 'application/json': { schema: schema || { type: 'object' } } } });
const xlsx = (description) => ({ description, content: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { schema: { type: 'string', format: 'binary' } } } });
const json = (properties, required) => ({ required: true, content: { 'application/json': { schema: { type: 'object', properties, required } } } });
const multipart = (properties) => ({ required: true, content: { 'multipart/form-data': { schema: { type: 'object', properties } } } });
const idParam = (name = 'id') => ({ name, in: 'path', required: true, schema: { type: 'string' } });

const Scope = {
    type: 'object',
    description: "Which of the caller's own Ready-to-Charge transactions to act on.",
    properties: {
        mode: { type: 'string', enum: ['all', 'batches', 'ids'] },
        file_ids: { type: 'array', items: { type: 'string' } },
        ids: { type: 'array', items: { type: 'string' } },
    },
};
const QueryBody = {
    view: { type: 'string', enum: ['all', 'inbox', 'unassigned', 'success', 'declined', 'history'], description: 'all = Transactions, inbox = Chargebook, unassigned = Charging Backlog (admins), history = the archive (Success / Declined rows exported or sent to Comms)' },
    chargeableOnly: { type: 'boolean', description: 'Only transactions an Active processor account can charge (Processor DB)' },
    filters: { type: 'object', description: 'Per-field filters: { field: { op, value | min/max | date | from/to | month } }. Virtual field `flag`: red | yellow | orange | none.' },
    sort: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, dir: { type: 'string', enum: ['asc', 'desc'] } } } },
    search: { type: 'string' },
    statusTab: { type: 'string', description: 'Chargebook tab: Ready to Charge | Sent to Processor | Other' },
    urgentOnly: { type: 'boolean' },
};

module.exports = {
    openapi: '3.0.3',
    info: {
        title: 'VNP Charge Central API',
        version: '1.0.0',
        description: 'Batches of transactions in the Charge Utility master template → Charging Backlog → Chargebooks → charged through a processor in bulk (child-template files) or one by one.\n\nThe browser session is held in HttpOnly cookies; API clients may send `Authorization: Bearer <access token>` instead. Roles: `admin`, `member`.',
    },
    servers: [{ url: '/api', description: 'Current host' }],
    tags: [
        { name: 'Auth' }, { name: 'Users' }, { name: 'Batches' }, { name: 'Transactions' },
        { name: 'Charging' }, { name: 'Processor DB' }, { name: 'Settings' }, { name: 'Notifications' }, { name: 'Access Portal' },
    ],
    components: {
        securitySchemes: {
            bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            cookieAuth: { type: 'apiKey', in: 'cookie', name: 'charge_at' },
        },
        schemas: { Scope },
    },
    security: [{ cookieAuth: [] }, { bearerAuth: [] }],
    paths: {
        '/auth/login': { post: { tags: ['Auth'], security: [], summary: 'Email + password → emails a one-time code', requestBody: json({ email: { type: 'string' }, password: { type: 'string' } }, ['email', 'password']), responses: { 200: ok('Code sent') } } },
        '/auth/verify': { post: { tags: ['Auth'], security: [], summary: 'Verify the code; sets the session cookies', requestBody: json({ email: { type: 'string' }, otp: { type: 'string' }, remember: { type: 'boolean' } }, ['email', 'otp']), responses: { 200: ok('Signed in') } } },
        '/auth/refresh': { post: { tags: ['Auth'], security: [], summary: 'Renew the session from the refresh cookie', responses: { 200: ok('Renewed') } } },
        '/auth/logout': { post: { tags: ['Auth'], security: [], summary: 'Clear the session cookies', responses: { 200: ok('Signed out') } } },
        '/auth/me': { get: { tags: ['Auth'], summary: 'Who is signed in', responses: { 200: ok('The user') } } },

        '/users': { get: { tags: ['Users'], summary: 'List users (admin)', responses: { 200: ok('Users') } } },
        '/users/invite': { post: { tags: ['Users'], summary: 'Invite a user by email (admin)', requestBody: json({ email: { type: 'string' }, first_name: { type: 'string' }, last_name: { type: 'string' }, role: { type: 'string', enum: ['admin', 'member'] } }, ['email', 'first_name', 'last_name']), responses: { 201: ok('Invited') } } },
        '/users/assignable': { get: { tags: ['Users'], summary: 'Active users for the assignee picker', responses: { 200: ok('Users') } } },
        '/users/{id}/role': { patch: { tags: ['Users'], summary: 'Change role (admin)', parameters: [idParam()], requestBody: json({ role: { type: 'string', enum: ['admin', 'member'] } }), responses: { 200: ok('Updated') } } },
        '/users/{id}': { delete: { tags: ['Users'], summary: 'Revoke access (admin)', parameters: [idParam()], responses: { 200: ok('Revoked') } } },

        '/files': {
            get: { tags: ['Batches'], summary: 'List batches with charging progress per batch', responses: { 200: ok('Batches') } },
            post: { tags: ['Batches'], summary: 'Upload a master-template batch (admin). Refused if a required column is missing or any row leaves Reservation ID, OTA ID, Card Number, Expiry date or CVV blank.', requestBody: multipart({ file: { type: 'string', format: 'binary' } }), responses: { 201: ok('Uploaded'), 400: ok('Validation failed') } },
        },
        '/files/{id}/issues': { get: { tags: ['Batches'], summary: 'Errors & exceptions for one upload (?format=xlsx to download)', parameters: [idParam()], responses: { 200: ok('{ file, issues, kinds }') } } },
        '/files/{id}/parse': { post: { tags: ['Batches'], summary: 'Parse an uploaded batch (async; poll GET /files/{id})', parameters: [idParam()], responses: { 202: ok('Started') } } },
        '/files/{id}': { get: { tags: ['Batches'], summary: 'A batch and its parse progress', parameters: [idParam()], responses: { 200: ok('Batch') } }, delete: { tags: ['Batches'], summary: 'Move to Trash (admin)', parameters: [idParam()], responses: { 200: ok('Trashed') } } },

        '/charges/columns': { get: { tags: ['Transactions'], summary: 'The master-template columns (and which are required)', responses: { 200: ok('Columns') } } },
        '/charges/query': { post: { tags: ['Transactions'], summary: 'Query a view with filters, sort, search, paging', requestBody: json({ ...QueryBody, limit: { type: 'integer' }, skip: { type: 'integer' }, recentByMe: { type: 'boolean' } }), responses: { 200: ok('{ items, total }') } } },
        '/charges/distinct/{field}': { post: { tags: ['Transactions'], summary: 'Distinct values for a column filter (respects the other filters)', parameters: [idParam('field')], requestBody: json({ ...QueryBody, valueSearch: { type: 'string' } }), responses: { 200: ok('{ values, total, blanks }') } } },
        '/charges/stats': { get: { tags: ['Transactions'], summary: 'Header stats for a view', parameters: [{ name: 'view', in: 'query', schema: { type: 'string' } }, { name: 'period', in: 'query', schema: { type: 'string', enum: ['all', 'year', 'month', 'week'] } }], responses: { 200: ok('Stats') } } },
        '/charges/analytics': { get: { tags: ['Transactions'], summary: 'Dashboard analytics (admin)', parameters: [{ name: 'period', in: 'query', schema: { type: 'string', enum: ['week', 'month', 'year', 'all'] } }], responses: { 200: ok('Analytics') } } },
        '/charges/export': { post: { tags: ['Transactions'], summary: 'Export rows in master-template format (+ app columns)', requestBody: json({ ...QueryBody, ids: { type: 'array', items: { type: 'string' } }, columns: { type: 'array', items: { type: 'string' } } }), responses: { 200: xlsx('Spreadsheet') } } },
        '/charges/archive': { post: { tags: ['Transactions'], summary: 'Success / Declined → History (admin): export the selected / filtered rows of that view, then archive them', requestBody: json({ view: { type: 'string', enum: ['success', 'declined'], default: 'success' }, ids: { type: 'array', items: { type: 'string' } }, filters: { type: 'object' }, search: { type: 'string' }, columns: { type: 'array', items: { type: 'string' } } }), responses: { 200: xlsx('Export (X-Archived-Count header)') } } },
        '/charges/send-to-comms': { post: { tags: ['Transactions'], summary: 'Declined → Comms Utility → History (admin): sends the selected / filtered Declined rows to Comms as one master-template batch; archived only once Comms accepts it', requestBody: json({ ids: { type: 'array', items: { type: 'string' } }, filters: { type: 'object' }, search: { type: 'string' } }), responses: { 200: { description: '{ sent, archived, batch_id, batch_name, received, created, duplicates, sent_at }' }, 502: { description: 'Comms unreachable or refused — nothing archived' }, 503: { description: 'COMMS_UTILITY_URL / COMMS_JWT_COMMUNICATION_SECRET not set' } } } },
        '/charges/comms-status': { get: { tags: ['Transactions'], summary: 'Whether the Comms Utility connection is configured', responses: { 200: { description: '{ configured: boolean }' } } } },
        '/charges/bulk-update': { post: { tags: ['Transactions'], summary: 'Set status / assignee (admin) / status date / notes on many rows', requestBody: json({ ids: { type: 'array', items: { type: 'string' } }, updates: { type: 'object' } }), responses: { 200: ok('{ matched, modified, skipped }') } } },
        '/charges/templates/bulk': { post: { tags: ['Transactions'], summary: 'Bulk-edit sheet prefilled with the selected rows and chosen columns', requestBody: json({ ids: { type: 'array', items: { type: 'string' } }, columns: { type: 'array', items: { type: 'string' } } }), responses: { 200: xlsx('Spreadsheet') } } },
        '/charges/bulk-file': { post: { tags: ['Transactions'], summary: 'Apply an edited bulk sheet, matched by Reservation ID (blank cells never wipe data)', requestBody: multipart({ file: { type: 'string', format: 'binary' } }), responses: { 200: ok('{ matched, updated, missing, forbidden }') } } },
        '/charges/templates/batch': { get: { tags: ['Transactions'], summary: 'Blank master template', responses: { 200: xlsx('Template') } } },
        '/charges': { post: { tags: ['Transactions'], summary: 'Add one transaction by hand (admin)', requestBody: json({ data: { type: 'object' } }), responses: { 201: ok('Created') } } },
        '/charges/{id}': { patch: { tags: ['Transactions'], summary: 'Workflow edit: status, assigned_to (admin), action_date, notes', parameters: [idParam()], requestBody: json({ updates: { type: 'object' } }), responses: { 200: ok('{ item }') } } },
        '/charges/{id}/full': { patch: { tags: ['Transactions'], summary: 'Edit any master-template field (members: own rows only)', parameters: [idParam()], requestBody: json({ updates: { type: 'object' } }), responses: { 200: ok('{ item }') } } },

        '/charging/scope': { post: { tags: ['Charging'], summary: "The caller's Ready-to-Charge counts: total, per batch, per suggested processor, and for a selection", requestBody: json({ ids: { type: 'array', items: { type: 'string' } } }), responses: { 200: ok('Summary') } } },
        '/charging/export': { post: { tags: ['Charging'], summary: "Charge in bulk: download the processor's child-template file; rows move to Sent to Processor", requestBody: json({ scope: { $ref: '#/components/schemas/Scope' }, processor_id: { type: 'string' } }, ['processor_id']), responses: { 200: xlsx('Processor file (X-Export-Count, X-Export-Id headers)') } } },
        '/charging/exports': { get: { tags: ['Charging'], summary: 'My recent processor files', responses: { 200: ok('{ items }') } } },
        '/charging/exports/{id}/download': { post: { tags: ['Charging'], summary: 'Download a processor file again (no status change)', parameters: [idParam()], responses: { 200: xlsx('Processor file') } } },
        '/charging/reconcile/preview': { post: { tags: ['Charging'], summary: "Read a processor's result file and show what would change (nothing is saved)", requestBody: multipart({ file: { type: 'string', format: 'binary' }, processor_id: { type: 'string' }, result_header: { type: 'string' } }), responses: { 200: ok('{ processor, reservation_header, result_header, rows, counts }') } } },
        '/charging/reconcile/apply': { post: { tags: ['Charging'], summary: 'Apply reviewed outcomes (Success / Declined)', requestBody: json({ rows: { type: 'array', items: { type: 'object', properties: { record_id: { type: 'string' }, outcome: { type: 'string', enum: ['Success', 'Declined'] }, raw: { type: 'string' } } } }, processor_name: { type: 'string' }, include_other: { type: 'boolean' } }, ['rows']), responses: { 200: ok('{ updated, success, declined, skipped }') } } },
        '/charging/runs': { post: { tags: ['Charging'], summary: 'Start a charge-individually run (ends any active one)', requestBody: json({ scope: { $ref: '#/components/schemas/Scope' } }), responses: { 201: ok('{ run }') } } },
        '/charging/runs/active': { get: { tags: ['Charging'], summary: 'My unfinished run, for resuming', responses: { 200: ok('{ run | null }') } } },
        '/charging/runs/{id}': { get: { tags: ['Charging'], summary: 'A run with its transactions in order', parameters: [idParam()], responses: { 200: ok('{ run, records, results, processors }') } } },
        '/charging/runs/{id}/outcome': { post: { tags: ['Charging'], summary: 'Mark one transaction Success / Failed / skipped (Success and Failed skip Sent to Processor)', parameters: [idParam()], requestBody: json({ record_id: { type: 'string' }, outcome: { type: 'string', enum: ['Success', 'Failed', 'skipped'] }, processor: { type: 'string' }, note: { type: 'string' } }, ['record_id', 'outcome']), responses: { 200: ok('{ run, item }') } } },
        '/charging/runs/{id}/position': { post: { tags: ['Charging'], summary: 'Save where the member is in the run', parameters: [idParam()], requestBody: json({ position: { type: 'integer' } }), responses: { 200: ok('{ run }') } } },
        '/charging/runs/{id}/milestone': { post: { tags: ['Charging'], summary: 'Record a celebrated milestone (25/50/75/100)', parameters: [idParam()], requestBody: json({ milestone: { type: 'integer' } }), responses: { 200: ok('{ run }') } } },
        '/charging/runs/{id}/finish': { post: { tags: ['Charging'], summary: 'Finish early — the rest stays Ready to Charge', parameters: [idParam()], responses: { 200: ok('{ run }') } } },
        '/charging/runs/{id}/abandon': { post: { tags: ['Charging'], summary: 'Abandon a run', parameters: [idParam()], responses: { 200: ok('{ run }') } } },

        '/settings/processors': {
            get: { tags: ['Settings'], summary: 'Processors (active only; ?all=1 for admins)', responses: { 200: ok('{ items }') } },
            post: { tags: ['Settings'], summary: 'Add a processor with its child-template mapping (admin)', requestBody: json({ name: { type: 'string' }, columns: { type: 'array', items: { type: 'object', properties: { header: { type: 'string' }, field: { type: 'string' } } } }, expiry_format: { type: 'string' }, date_format: { type: 'string' }, card_format: { type: 'string' }, result_header: { type: 'string' } }, ['name', 'columns']), responses: { 201: ok('{ item }') } },
        },
        '/settings/processors/parse-template': { post: { tags: ['Settings'], summary: "Read a child template's headers and suggest the master field for each (admin)", requestBody: multipart({ file: { type: 'string', format: 'binary' } }), responses: { 200: ok('{ columns, expiry_format, result_header }') } } },
        '/settings/processors/{id}': { patch: { tags: ['Settings'], summary: 'Edit mapping / formats / on-off (admin)', parameters: [idParam()], requestBody: json({}), responses: { 200: ok('{ item }') } }, delete: { tags: ['Settings'], summary: 'Delete a custom processor (admin)', parameters: [idParam()], responses: { 200: ok('Deleted') } } },
        '/settings/processors/{id}/template': { get: { tags: ['Settings'], summary: 'Blank child template', parameters: [idParam()], responses: { 200: xlsx('Template') } } },
        '/settings/fields': {
            get: { tags: ['Settings'], summary: 'Master template: field types + custom fields', responses: { 200: ok('{ types, builtin_count, custom }') } },
            post: { tags: ['Settings'], summary: 'Add a custom master-template field (admin)', requestBody: json({ label: { type: 'string' }, field: { type: 'string', description: 'auto from label when blank' }, type: { type: 'string' } }, ['label', 'type']), responses: { 201: ok('{ item }') } },
        },
        '/settings/fields/{id}': { delete: { tags: ['Settings'], summary: 'Remove a custom field (stored values are kept)', parameters: [idParam()], responses: { 200: ok('Removed') } } },
        '/processor-db': { get: { tags: ['Processor DB'], summary: 'Properties × processor statuses', parameters: ['q', 'processor', 'status', 'page', 'limit'].map((n) => ({ name: n, in: 'query', schema: { type: 'string' } })), responses: { 200: ok('{ items, total, processors }') } } },
        '/processor-db/stats': { get: { tags: ['Processor DB'], summary: 'Counts per processor and status', responses: { 200: ok('Stats') } } },
        '/processor-db/upload': { post: { tags: ['Processor DB'], summary: 'Replace the Processor DB with a file in the template format (admin)', requestBody: multipart({ file: { type: 'string', format: 'binary' } }), responses: { 200: ok('{ imported, skipped }') } } },
        '/processor-db/template': { get: { tags: ['Processor DB'], summary: 'Blank Processor DB template', responses: { 200: xlsx('Template') } } },
        '/processor-db/export': { get: { tags: ['Processor DB'], summary: 'The whole Processor DB as a file', responses: { 200: xlsx('Processor DB') } } },
        '/processor-db/{id}/status': { patch: { tags: ['Processor DB'], summary: 'Set one processor status for a property (admin)', parameters: [idParam()], requestBody: json({ processor: { type: 'string' }, status: { type: 'string', enum: ['Active', 'Requested', 'Closed', 'Not created'] } }), responses: { 200: ok('{ item }') } } },
        '/settings/statuses': { post: { tags: ['Settings'], summary: 'Add a custom status (admin)', requestBody: json({ name: { type: 'string' }, variant: { type: 'string' }, destination: { type: 'string', enum: ['active', 'history', 'declined'] } }, ['name']), responses: { 201: ok('{ item }') } } },
        '/statuses': { get: { tags: ['Settings'], summary: 'Status catalogue with colours', responses: { 200: ok('{ items }') } } },

        '/notifications': { get: { tags: ['Notifications'], summary: 'My notifications', responses: { 200: ok('{ items, unread, unseen }') } } },

        '/external-auth/generate-token': { post: { tags: ['Access Portal'], security: [{ bearerAuth: [] }], summary: 'JWT_COMMUNICATION_SECRET → service token', responses: { 200: ok('{ token, expiresIn }') } } },
        '/access-portal/v1/roles': { get: { tags: ['Access Portal'], security: [{ bearerAuth: [] }], summary: 'Roles: admin, member', responses: { 200: ok('Roles') } } },
        '/access-portal/v1/users': { get: { tags: ['Access Portal'], security: [{ bearerAuth: [] }], summary: 'Find a user by email', parameters: [{ name: 'email', in: 'query', schema: { type: 'string' } }], responses: { 200: ok('User or null') } }, post: { tags: ['Access Portal'], security: [{ bearerAuth: [] }], summary: 'Create a user directly', responses: { 201: ok('{ id }') } } },
        '/access-portal/v1/auth/handoff': { get: { tags: ['Access Portal'], security: [], summary: 'Portal tab lands here; forwards the code to /auth/handoff', responses: { 303: { description: 'Redirect' } } }, post: { tags: ['Access Portal'], security: [], summary: 'Redeem a handoff code and start a session', responses: { 200: ok('Signed in') } } },
    },
};
