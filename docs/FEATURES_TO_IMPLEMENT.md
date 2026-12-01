# Current implementation and remaining work

Reviewed against the code on 1 December 2026. This replaces the older feature
matrix and its contradictory recommended order. September audits are historical.

| Area | Current implementation | Remaining boundary |
| --- | --- | --- |
| Recruitment | OTP/Google login, dossier, private uploads/OCR, search, applications, shortlist, messages, interviews, referrals and admin tools | Provider credentials and operational configuration remain deployment responsibilities. |
| Training-centre operations | Live planning, rooms, teachers, formations, dated fees, students, group history, student receipts, attendance, leads, teacher payment records, monthly statistics, profile, settings and public presentation | Recorded payments are entered by staff; this is not an online payment gateway. |
| Teacher/student access | Centre settings link a member account to its actual teacher/student dossier; personal workspaces read only the server-linked records | Prototype quizzes, teaching resources and advanced student results remain design previews. The live personal workspace covers planning, attendance and recorded payments. |
| Mobile | Dossier, documents, tasks, spoken estimates, job search/detail/application, application withdrawal, recruiter threads, interview schedule and notification inbox | The complete multi-section language exam opens in the browser and requires browser sign-in. Native camera/microphone and store builds require physical-device checks. |
| Languages | All named mobile interface keys have French, Arabic, German and English resources, with interpolation/coverage tests. Shared copy translation covers deeper screen labels and text. | Editorial review of dynamic server messages, plural grammar and device layouts remains useful. |
| Client incidents | Rendering boundaries report minimal error metadata to the API; administrators inspect `/admin/incidents`; scheduler removes records after 30 days | This does not capture native process crashes, replace uptime monitoring or configure an external alerting account. |
| Verification | Backend feature/unit tests; frontend contracts, type-check/lint/build; mobile type-check/release/i18n/account-switch tests; Playwright journeys against an isolated real API | Browser coverage currently covers application/recruiter visibility, centre persistence and expired sessions, not every workflow. |
| Billing | Subscription/placement schema exists | Explicitly excluded from this implementation at the user's request. No checkout or gateway is claimed. |

## Training permissions and data

`TrainingOperationsController` uses the timetable's centre membership checks.
Attendance validates the historical course roster and prevents stale updates.
Teachers can take attendance only for courses linked to their own server identity.
Teacher payments require finance permissions, remain auditable after cancellation,
and are excluded from statistics once canceled. Profile/site edits use versions.
Publishing is explicit; an unpublished centre's public endpoint returns 404.

A platform administrator opens **Centre → Paramètres** to grant an existing
Training Center account membership. Direction/administration then links TEACHER
and STUDENT accounts to the corresponding teacher/student record. Those users open
**Mon espace**; the API ignores client-supplied identity selectors.

## Language assessment accuracy

Software checks cannot establish CEFR accuracy. Existing B2–C2 results remain
held for administrator review. `docs/LANGUAGE_TEST_SCORING.md` records the known
calibration limitations; no threshold was loosened to improve superficial results.

Use `backend/scripts/evaluate-language-grades.py` on consented, independently
rated held-out samples to report agreement, false passes and false failures by
level and skill. Missing coverage is explicit. Qualified ratings and representative
speech/writing samples still need to be collected before claiming accuracy.

## Release requirements outside the repository

- Configure real OTP/OAuth/OCR/AI providers and run the queue/scheduler.
- Run migrations, including the December operations and incident tables.
- Configure EAS public API/web URLs, associate the Expo project and use the store
  accounts' signing credentials. Native credentials now use SecureStore; explicit
  sign-out clears offline writes, and an account change cannot replay a previous
  account's outbox.
- Follow `deploy/README.md` for database backup, off-server retention and restore
  exercises. Repository scripts do not prove those operations are configured on
  a running host.
