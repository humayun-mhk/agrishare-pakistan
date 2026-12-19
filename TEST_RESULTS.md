# AgriShare test results

## Backend

Command: `python -m pytest backend/tests -q -p no:cacheprovider`

Latest run: **2 passed** (Python 3.14.6).

Covered scenarios:

- Farmer/owner registration and role/resource authorization.
- Equipment creation and keyword/location search.
- Booking request totals, duplicate request and reservation conflicts.
- Rejection of farmer-side approval attempts and conflicting second reservations.
- Failed payment, idempotent replay, successful JazzCash simulation and booking/payment state separation.
- Owner rental start/completion, completed-rental review and duplicate-review rejection.
- Authenticated WebSocket message persistence, participant history access and forbidden outsider access.
- Cash-on-pickup, owner-only cash receipt, notification presence and JSON-store restart persistence.
- Password change, immediate access-token revocation and password hash exclusion from user responses.

## Frontend

- `npm test`: **1 passed, 0 failed**.
- `npm run build`: **passed**, Vite 6.4.3; 1,744 modules transformed.
- `python -m compileall -q backend/app backend/scripts backend/tests`: **passed**.
- IAM and CloudWatch JSON parsed successfully; CloudFormation template YAML syntax parsed successfully. No CloudFormation deployment validation or live AWS changeset was run.
- Homepage visual checks were performed at 375, 430, 768, 1024, 1440 and 1920 CSS pixels; owner dashboard, listing form, chat and checkout were checked at 375px, with no horizontal overflow.

## Environment and unverified checks

- Python 3.12 is the target; local tests ran on Python 3.14.6 because 3.12 was not available in the active shell.
- DynamoDB Local integration was not run because Docker availability has not been verified; tests used the in-memory repository, plus JSON persistence reopen checks.
- No real AWS, S3, SNS, CloudWatch, HTTPS deployment or browser-based end-to-end backend test was performed.
- `TEST_RESULTS.md` should be updated after the final frontend build and any DynamoDB Local run.
