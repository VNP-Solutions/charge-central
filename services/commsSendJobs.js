// "Send to Comms & archive" as a tracked job, so the page can show progress.
// Jobs live in memory (they take seconds) and are forgotten after 30 minutes.
const crypto = require('crypto');
const chargeService = require('./chargeService');

const STEPS = [
    { key: 'collect', label: 'Collecting declined transactions' },
    { key: 'build', label: 'Building the master template file' },
    { key: 'connect', label: 'Connecting to Comms Utility' },
    { key: 'deliver', label: 'Comms Utility is creating the batch' },
    { key: 'archive', label: 'Moving transactions to History' },
];
const TTL_MS = 30 * 60 * 1000;
const jobs = new Map();

function prune() {
    const cutoff = Date.now() - TTL_MS;
    for (const [id, j] of jobs) if (j.updated < cutoff) jobs.delete(id);
}

function view(job) {
    const idx = STEPS.findIndex((s) => s.key === job.stage);
    // Weighted so the bar moves honestly: the Comms call is the long wait.
    const weights = { collect: 5, build: 10, connect: 10, deliver: 45, archive: 30 };
    let pct = 0;
    STEPS.forEach((s, i) => {
        if (i < idx) pct += weights[s.key];
        if (i === idx && s.key === 'archive' && job.total) pct += weights.archive * (job.archived_done / job.total);
        // Waiting on Comms: ease toward (never reach) the end of the step.
        if (i === idx && s.key === 'deliver' && job.status === 'running') pct += weights.deliver * 0.9 * (1 - Math.exp(-(Date.now() - job.stage_at) / 5000));
    });
    if (job.status === 'done') pct = 100;
    return {
        id: job.id,
        status: job.status, // running | done | failed
        stage: job.stage,
        steps: STEPS.map((s, i) => ({
            ...s,
            state: job.status === 'done' || i < idx ? 'done' : i === idx ? (job.status === 'failed' ? 'failed' : 'active') : 'pending',
        })),
        percent: Math.round(pct),
        total: job.total,
        archived_done: job.archived_done,
        batch_name: job.batch_name,
        result: job.result,
        error: job.error,
        started_at: job.started,
        elapsed_ms: Date.now() - job.started,
    };
}

/** Validate + select synchronously (errors return straight to the caller), then run. */
async function start(args) {
    prune();
    const rows = await chargeService.archivableRows({ ...args, view: 'declined' });
    const job = {
        id: crypto.randomUUID(),
        user_id: String(args.user.id),
        status: 'running',
        stage: 'collect',
        stage_at: Date.now(),
        total: rows.length,
        archived_done: 0,
        batch_name: null,
        result: null,
        error: null,
        started: Date.now(),
        updated: Date.now(),
    };
    jobs.set(job.id, job);
    const touch = () => { job.updated = Date.now(); };
    setImmediate(async () => {
        try {
            const result = await chargeService.sendDeclinedToComms({
                ...args,
                rows,
                onStage: (stage, receipt) => { job.stage = stage; job.stage_at = Date.now(); if (receipt) job.batch_name = receipt.batch_name; touch(); },
                onProgress: (done) => { job.archived_done = done; touch(); },
            });
            job.result = result;
            job.batch_name = result.batch_name;
            job.status = 'done';
        } catch (err) {
            job.status = 'failed';
            job.error = err.message || 'Could not send to Comms Utility.';
        }
        touch();
    });
    return view(job);
}

function get(id, user) {
    const job = jobs.get(id);
    if (!job || (user && job.user_id !== String(user.id))) return null;
    return view(job);
}

module.exports = { start, get, STEPS };
