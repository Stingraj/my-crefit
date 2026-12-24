const { TestEnvironment } = require(require.resolve('jest-environment-node', { paths: [require.resolve('jest-runner')] }));

const home = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Tests normally get a copy of the environment, so they can't move the clock's time zone. Here `travel` moves the real one. */
module.exports = class Zones extends TestEnvironment {
  async setup() {
    await super.setup();
    this.global.travel = (zone) => { process.env.TZ = zone; };
  }
  async teardown() {
    process.env.TZ = home;
    await super.teardown();
  }
};
