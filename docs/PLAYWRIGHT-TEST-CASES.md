# Adding test cases from Playwright

## 1. Get an integration token
In the QA app open **Automation > Tokens** and create one for the project (or `POST /api/automation/tokens?project_id=1&name=Playwright` while signed in as admin/lead). Copy the `token` — it is shown once.

## 2. The API
`POST /api/automation/cases` with `Authorization: Bearer <token>`. The token decides the project.

```json
{
  "cases": [
    {
      "title": "Login works",
      "external_id": "tests/login.spec.ts > Login > works",
      "priority": "High",
      "kind": "Automated",
      "status": "Active",
      "preconditions": "User exists",
      "steps": [{ "action": "Open the page", "expected": "Form is shown" }],
      "folder": "Login",
      "test_source": "Playwright",
      "tags": ["smoke"],
      "metadata": { "file": "tests/login.spec.ts" }
    }
  ]
}
```

Up to 1000 cases per call. Only `title` is required. Priority is Low/Medium/High/Critical, kind is Manual/Automated/Both, status is Active/Draft/Deprecated. The folder is created if missing.

If a case with the same `external_id` already exists in the project it is updated (a new version is stored only when something changed) instead of duplicated.

Response: `{ created, updated, unchanged, failed, cases: [{ index, id, key: "TC-12", result }] }`. A bad case is reported under `failed` and does not stop the others.

```
curl -X POST "$QA_URL/api/automation/cases" -H "Authorization: Bearer $QA_TOKEN" -H "content-type: application/json" -d @cases.json
```

## 3. Straight from Playwright
Copy `integrations/playwright/qa-cases-reporter.js` next to `playwright.config.*`:

```js
reporter: [['list'], ['./qa-cases-reporter.js']],
```

```
QA_URL=http://localhost:8002 QA_TOKEN=... npx playwright test
```

Every test found becomes a case (use `QA_DRY_RUN=1` to preview). Annotate tests for more detail: `priority`, `precondition`, and `step` (`"action => expected"`). `@tags` in the title or `{ tag: '@smoke' }` become tags. Run results can still be sent with the existing JUnit endpoint `POST /api/automation/ci/{cycle_id}`.
