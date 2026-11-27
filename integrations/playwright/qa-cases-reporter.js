// Playwright reporter: sends every test it finds to Docpanel QA as a test case.
// Re-running updates the same cases (matched by file > describe > title) instead of duplicating them.
//
//   playwright.config.js:
//     reporter: [['list'], ['./qa-cases-reporter.js']]
//
//   Environment:
//     QA_URL     base address of the QA app, e.g. http://localhost:8002   (required)
//     QA_TOKEN   project integration token (create under Automation > Tokens) (required)
//     QA_FOLDER  folder for the cases; default is the spec file's name
//     QA_DRY_RUN=1  print what would be sent without sending it
//
//   Optional per-test annotations:
//     test('Login works', { annotation: [
//       { type: 'priority', description: 'High' },            // Low | Medium | High | Critical
//       { type: 'precondition', description: 'User exists' },
//       { type: 'step', description: 'Open the page => Form is shown' }, // "action => expected", repeat per step
//     ] }, async ({ page }) => { ... });
//   Tags (@smoke in the title, or { tag: '@smoke' }) are sent as tags.

const path = require('path');

class QaCasesReporter {
  constructor(options = {}) {
    this.url = (options.url || process.env.QA_URL || '').replace(/\/+$/, '');
    this.token = options.token || process.env.QA_TOKEN || '';
    this.folder = options.folder || process.env.QA_FOLDER || '';
    this.dry = process.env.QA_DRY_RUN === '1';
    this.cases = [];
  }

  printsToStdio() {
    return false;
  }

  onBegin(config, suite) {
    const root = config.rootDir || process.cwd();
    for (const test of suite.allTests()) {
      const file = path.relative(root, test.location.file).split(path.sep).join('/');
      const titles = test.titlePath().filter(Boolean);
      // titlePath is [project, file, ...describes, title]; drop the leading project/file entries
      const names = titles.filter((t) => t !== file && t !== path.basename(file) && t !== test.parent?.project()?.name);
      const note = (type) => (test.annotations || []).filter((a) => a.type === type).map((a) => a.description || '');
      const priority = (note('priority')[0] || 'Medium').trim();
      const steps = note('step').map((text) => {
        const [action, expected = ''] = text.split('=>').map((x) => x.trim());
        return { action, expected };
      });
      const tags = [...new Set([...(test.tags || []), ...(test.title.match(/@[\w-]+/g) || [])])];
      this.cases.push({
        title: test.title.replace(/\s*@[\w-]+/g, '').trim().slice(0, 300) || test.title.slice(0, 300),
        external_id: `${file} > ${names.join(' > ')}`.slice(0, 500),
        priority: ['Low', 'Medium', 'High', 'Critical'].includes(priority) ? priority : 'Medium',
        kind: 'Automated',
        preconditions: note('precondition').join('\n'),
        steps,
        tags,
        folder: this.folder || path.basename(file),
        metadata: { file, line: test.location.line, describe: names.slice(0, -1).join(' > ') },
      });
    }
  }

  async onEnd() {
    if (!this.cases.length) return;
    if (this.dry) {
      console.log(`[qa] dry run — ${this.cases.length} case(s):`);
      for (const c of this.cases) console.log(`  - ${c.external_id}`);
      return;
    }
    if (!this.url || !this.token) {
      console.warn('[qa] QA_URL and QA_TOKEN are required to add test cases — skipped.');
      return;
    }
    try {
      const res = await fetch(`${this.url}/api/automation/cases`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` },
        body: JSON.stringify({ cases: this.cases }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn(`[qa] could not add test cases (${res.status}): ${JSON.stringify(body.detail || body)}`);
        return;
      }
      console.log(`[qa] test cases: ${body.created} created, ${body.updated} updated, ${body.unchanged} unchanged, ${body.failed} failed`);
    } catch (err) {
      console.warn(`[qa] could not reach ${this.url}: ${err.message}`);
    }
  }
}

module.exports = QaCasesReporter;
