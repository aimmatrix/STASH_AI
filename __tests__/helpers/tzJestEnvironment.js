/**
 * Jest environment that pins the process time zone for ONE test file.
 *
 * Why this exists: assigning process.env.TZ inside a test file does NOT change
 * the zone under jest — the sandboxed `process.env` is a COPY, so V8 never sees
 * the assignment. A DST test that "sets TZ" in its own body therefore silently
 * runs in whatever zone the machine has (it only passed on a Europe/London dev
 * machine). An environment constructor runs in the real Node context, where the
 * assignment is honoured (Node re-reads TZ on every write).
 *
 * Use per file, no jest.config change, no effect on any other suite:
 *
 *   /** @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 *    *  @jest-environment-options {"tz": "Europe/London"} *\/
 *
 * The previous TZ is restored in teardown() — jest reuses workers, so leaking
 * a zone would change the next suite's Date maths.
 */
const { TestEnvironment: NodeEnvironment } = require('jest-environment-node');

const DEFAULT_TZ = 'Europe/London';

class TzEnvironment extends NodeEnvironment {
    constructor(config, context) {
        const requested = (config.projectConfig.testEnvironmentOptions || {}).tz || DEFAULT_TZ;
        const previous = process.env.TZ;
        // Before super(): the sandbox's process.env copy is taken there.
        process.env.TZ = requested;
        super(config, context);
        this.previousTz = previous;
        this.requestedTz = requested;
    }

    async setup() {
        await super.setup();
        // Exposed so a test can fail LOUDLY if the zone did not take effect.
        this.global.__TEST_TZ__ = this.requestedTz;
    }

    async teardown() {
        if (this.previousTz === undefined) delete process.env.TZ;
        else process.env.TZ = this.previousTz;
        await super.teardown();
    }
}

module.exports = TzEnvironment;
