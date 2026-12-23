// Run in an isolated browser profile. No server or shared save key is needed.
process.chdir(require('node:path').resolve(__dirname, '..'));
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
async function verify() {
  const browser = await chromium.launch({
    channel: process.env.PARCEL_BROWSER || 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1050, height: 700 } });
    page.on('pageerror', (e) => {
      errors.push(e.stack);
      console.error(e.stack);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const url = pathToFileURL('index.html') + '?check=';
    const full = !process.argv.includes('--quick');
    await page.goto(url + (full ? 'release' : 'smoke'));
    const result = await page.waitForFunction(
      (full) => {
        const e = document.querySelector('#checkResults');
        if (!e) return;
        const r = JSON.parse(e.textContent);
        if (!full || r.finished || r.results.some((t) => !t.pass)) return r;
      },
      full,
      { polling: 300, timeout: 150000 },
    );
    const r = await result.jsonValue();
    console.log(
      JSON.stringify({
        passed: r.passed,
        total: r.total,
        failed: r.results.filter((x) => !x.pass).map((x) => [x.name, x.error?.slice(0, 400)]),
        metres: r.results.at(-1).totalMetres,
        errors,
      }),
    );
    assert.equal(r.passed, r.total);
    if (full) assert.ok(r.finished);
    assert.ok(r.total >= (full ? 74 : 30));
    assert.deepEqual(errors, []);
    if (process.argv.includes('--report'))
      require('node:fs').writeFileSync(
        'parcel/expansion-checks.json',
        JSON.stringify(r, null, 2) + '\n',
      );
  } finally {
    await browser.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
