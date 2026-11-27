# TCMS to Ubuntu: One Testcase Automation Flow

## 1. Goal

Click **Run** in TCMS to execute one existing Playwright testcase on a separate Ubuntu PC. After execution, automatically show the testcase result and screenshot in TCMS.

Everything runs on the local network. GitHub, Bitbucket, Jenkins, and external CI/CD services are not required.

This document describes the plan. It does not implement the feature.

## 2. Simple Flow

**Select testcase in TCMS → Click Run → Ubuntu runs the test → Upload result and screenshot → View them in TCMS**

| Step | What happens |
|---|---|
| 1 | The user selects one testcase and clicks Run. |
| 2 | TCMS saves a job with a unique Run ID and shows Queued. |
| 3 | A small Runner Agent on Ubuntu asks TCMS for a job. |
| 4 | TCMS assigns the job to the agent. |
| 5 | The agent starts the mapped Playwright testcase. |
| 6 | Playwright saves the test result and a screenshot. |
| 7 | The agent uploads both files to TCMS. |
| 8 | TCMS displays Passed or Failed and a screenshot preview. |

The browser does not send commands directly to Ubuntu. The TCMS backend manages the request.

## 3. What Runs on Each Machine?

| TCMS machine | Ubuntu automation PC |
|---|---|
| TCMS frontend and backend | Runner Agent |
| Database containing jobs and results | Existing Playwright test code |
| Storage for uploaded screenshots | Required runtime and Playwright browsers |
| Run button and result screen | Temporary output folder for each run |

The Runner Agent is a background program. It checks TCMS for jobs, starts the test, and uploads the output.

## 4. Requirements Before Starting

- TCMS is running and accessible from Ubuntu over the local network.
- Ubuntu can access the application being tested.
- One Playwright testcase already runs successfully on Ubuntu.
- The testcase can produce a result file and a screenshot.
- One TCMS testcase is mapped to that automation test.
- A private runner token is available for agent authentication.
- Both machines have enough storage for the output files.

Use the TCMS server's LAN address in the runner configuration. Do not use `localhost` or `127.0.0.1` to reach a different PC. Use HTTPS for the connection and keep the database private.

If execution must work without internet access, install all dependencies and browser binaries beforehand.

## 5. Example Testcase

**TCMS testcase:** TC-101 — Valid Login

**Automation test:** An existing Playwright test that opens the application, enters valid credentials, and checks the dashboard.

**Expected output:**

- Test result: Passed or Failed
- Execution start time and duration
- Failure message, when available
- Screenshot of the final test state

For this demonstration, capture a screenshot for both passing and failing tests. If the browser cannot start, TCMS should show an execution error and explain that no screenshot is available.

## 6. Implementation Steps

### Step 1: Confirm the test works on Ubuntu

Run the existing testcase directly on Ubuntu. Confirm that it produces a result file and screenshot. First identify whether the project uses Node.js Playwright Test or Python Playwright with pytest, because their execution and reporting settings differ.

### Step 2: Link the testcase

Save a mapping between TC-101 and the exact automation test identifier. This ensures the runner executes only that testcase.

Use a fixed, approved test selection. Do not allow users to enter arbitrary shell commands.

### Step 3: Create a job from the Run button

When the user clicks Run, TCMS checks permission, creates a Run ID, and saves the selected testcase. The screen immediately shows Queued; it does not wait for the test to finish.

### Step 4: Connect the Runner Agent

Configure the agent with the TCMS LAN URL, runner token, test folder, and output folder. The agent checks for jobs approximately every five seconds.

The agent initiates the connection to TCMS. A separate incoming API port on Ubuntu is not needed for this flow.

### Step 5: Execute the test

The agent claims the job, marks it Running, and starts the selected test. Each run gets its own output folder so files from earlier runs are not overwritten.

### Step 6: Upload the output

The agent uploads the test result and screenshot using an authenticated TCMS API. TCMS links them to the Run ID and testcase execution.

Store result details and file metadata in the database. Store the screenshot in persistent TCMS storage.

### Step 7: Display the result

The TCMS screen refreshes the run status periodically. When the result and screenshot have been saved, it displays the final outcome and screenshot preview.

### Step 8: Keep the runner available

Run the agent as an Ubuntu systemd service. It should start when the PC boots and restart after a process failure. Use a non-root service account.

## 7. Required API Responsibilities

These are responsibilities, not final API route names.

| API | Purpose |
|---|---|
| Create run | Save the selected testcase as a job. |
| Runner heartbeat | Tell TCMS that the Ubuntu agent is available. |
| Claim job | Assign one queued job to the agent. |
| Update run | Record that execution has started or failed. |
| Upload result | Save Passed or Failed, duration, and error details. |
| Upload screenshot | Save and link the image to the execution. |
| Get run details | Show current status, result, and screenshot in TCMS. |

Existing local-runner, JUnit import, and attachment features can be reused where suitable. They need to be checked and connected for this specific flow.

## 8. Example Output Folders

**Ubuntu PC — temporary execution files:**

```text
automation-output/
└── run-125/
    ├── results.xml
    ├── screenshot.png
    └── execution.log
```

**TCMS — persistent uploaded files:**

```text
automation-storage/
└── run-125/
    └── screenshot.png
```

The database stores Run ID 125, the testcase link, result, duration, and screenshot location. These folder names are examples.

## 9. What the User Sees

| Stage | TCMS display |
|---|---|
| After clicking Run | Run #125 — Queued |
| During execution | Run #125 — Running |
| During upload | Run #125 — Uploading |
| After successful processing | Run #125 — Completed; TC-101 — Passed or Failed |
| Browser or runner failure | Run #125 — Execution Error, with a reason |

A failed testcase is still a completed execution if its results were collected successfully.

## 10. Basic Failure Handling

| Situation | Expected behaviour |
|---|---|
| Runner is offline | Show a clear message; do not show Running. |
| User double-clicks Run | Treat the repeated submission as the same request. |
| Another run is active | For this first version, show Busy and reject a new request. |
| Test assertion fails | Show Failed and upload the available screenshot. |
| Test process exceeds its time limit | Stop the process and show an execution timeout. |
| Upload fails | Keep local output and retry the upload without rerunning the test. |
| Screenshot is missing | Show the result and clearly mark the screenshot as unavailable. |

Only mark the normal flow complete after the expected output is saved. Do not silently treat an upload failure as success.

## 11. Success Checklist

- Clicking Run starts the mapped testcase on the separate Ubuntu PC.
- Only the selected testcase executes.
- TCMS shows Queued, Running, and the final state.
- Passed and Failed results are linked to the correct testcase and Run ID.
- The uploaded screenshot can be viewed by an authorised TCMS user.
- Upload retry does not create duplicate results.
- An offline runner or execution failure produces a clear message.
- The Runner Agent starts automatically after Ubuntu reboots.

## 12. Scope and Initial Estimate

This first version covers **one testcase, one Ubuntu runner, one execution at a time, result upload, and screenshot display**.

Multiple queued requests, parallel execution, full HTML reports, videos, traces, scheduling, and advanced restart recovery are later phases.

Initial estimate: approximately **4–8 hours**, assuming the existing testcase works, both machines are accessible, and no major setup issues are found. Confirm the estimate after checking the current runner and test configuration.
