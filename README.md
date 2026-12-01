# EDUX

EDUX is a clean, multi-school school-management platform. It is being built as a new product; the older `sms` installation is retained separately as a reference and is not part of this application.

## Product foundation

- One school tenant per URL path, for example `/asian-academy/teacher`.
- Responsive web interface and shared Android/iOS client using Expo.
- Modular NestJS REST API with school membership and role-based access boundaries.
- Working first-release workflows for student profiles and photos, configurable required fields, permission-filtered exports, class creation, enrolment, teacher rosters, daily attendance, and a read-only student progress portal.
- MySQL data model for students, staff, classes, attendance, grades, fees, library, notifications, audits, and subscriptions.
- Provider-neutral monthly billing boundary intended for eSewa/Khalti adapters.
- No payment credentials or real student records are included in this repository.

## Local setup

Requirements: Node.js 22+, npm, and a MySQL-compatible database. Create a dedicated database and database user for EDUX; do not reuse the reference system's database account.

1. Copy `apps/api/.env.example` to `apps/api/.env`.
2. Set `DATABASE_URL` to the dedicated EDUX database and replace `JWT_SECRET` with a random value of at least 32 characters.
3. Copy `apps/client/.env.example` to `apps/client/.env`. For a physical device, replace `localhost` with the development computer's LAN IP and add the Expo origin to `CORS_ORIGINS` in the API environment.
4. Install and initialize the API:

   ```powershell
   cd apps/api
   npm install
   npm run prisma:generate
   npm run prisma:migrate
   npm run start:dev
   ```

5. In a second terminal, start the cross-platform client:

   ```powershell
   cd apps/client
   npm install
   npm run web
   ```

   Use `npm run android` or `npm run ios` to open the native app through Expo. Building iOS binaries requires macOS and Apple signing.

The API listens on port 3000 by default. Configure `EXPO_PUBLIC_API_URL` for the device or browser that will run the client; `localhost` on a phone refers to the phone, not the development computer.

## Tenancy and access

Every school-owned record carries a school identifier. Authenticated requests are scoped to a verified school membership, and role permissions are evaluated server-side. The client must never be treated as an authorization boundary. Owner-only subscription and role-management actions remain separate from teacher, student, library, and finance permissions.

The current web/native client supports student profile creation and editing, private profile-photo upload, school-configurable required profile fields, classroom creation, enrolment into a classroom, and recording present/absent/late/excused attendance. Student accounts can view their own profile, attendance summaries, published grades, and assigned teachers; student profile editing is not exposed to students. Student CSV export and contact/personal/photo access are permission-gated on the API. Teachers can only see assigned classrooms and their rosters.

Set `EDUX_PRIVATE_FILES_DIR` to persistent storage outside any public web root. Student photos are size-limited, signature-checked, and served only through authenticated API routes. The database schema has changed; run Prisma generation and a migration before using these features.

## Global Super Admin

The Super Admin is a separate global role, does not require a school membership, and has its own login at `/super-admin/login` and dashboard at `/super-admin`. School Admin users continue to sign in through their school slug at `/[schoolSlug]/login`.

The initial account is created only after applying migrations. Set `SUPER_ADMIN_INITIAL_PASSWORD` for the seed process; it uses the API's scrypt hasher and never changes an existing account's password or privileges. The initial account must change its temporary password at first login. The seed creates no school membership and aborts if the email already belongs to an incompatible account.

```powershell
Set-Location C:\xampp\htdocs\edux\apps\api
npm run prisma:generate
npm run prisma:deploy
npm run build

$securePassword = Read-Host "Initial Super Admin password" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:SUPER_ADMIN_INITIAL_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  npm run seed:super-admin
} finally {
  Remove-Item Env:SUPER_ADMIN_INITIAL_PASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}
```

Super Admin sessions are short-lived, stored by token hash, revalidated against the active global role on each protected API request, and revoked on logout. The dashboard reads and manages schools, users, subscriptions, payments, platform settings, global audit logs, and API/database health from MySQL. Platform settings reject secret-like keys; do not use them to store credentials.

## School self-registration and website integration

The public `/register-school` page submits a pending request and sends an email verification link. A request cannot be approved until the administrator address is verified. Manual approval is the default; a Super Admin can enable automatic approval by saving the platform setting `schools.autoApproval.enabled` to `true`. Approval creates the school tenant, an immutable EDUX school ID, an available unique slug, an owner membership, a 30-day trial for the selected active package, a public integration identifier, and (for a new user) a one-time owner setup invitation. Rejection, approval, verification and domain changes are audited.

At least one active subscription package must exist before a school can register. In the Super Admin dashboard, open **Packages** to create a package and activate it for the registration form. New packages are created inactive so they can be reviewed before schools select them. The package editor controls price, billing period, student/teacher/staff limits, storage, modules, integrations, and custom-domain access.

Email delivery is real and requires SMTP configuration. Set `EDUX_PUBLIC_URL`, `EDUX_API_PUBLIC_URL`, `SMTP_URL`, and `EMAIL_FROM` in `apps/api/.env`. SMTP_URL and EMAIL_FROM must both be set or both be left blank; when SMTP is enabled, EDUX_PUBLIC_URL must be an absolute HTTP(S) URL. Use an SMTP URL such as `smtps://URL_ENCODED_USER:URL_ENCODED_PASSWORD@smtp.example.com:465` or `smtp://URL_ENCODED_USER:URL_ENCODED_PASSWORD@smtp.example.com:587`. URL-encode reserved characters in credentials, keep credentials only in the untracked `.env`, and never paste them into source, logs, or support requests. For local Expo development, the public URLs are typically `http://localhost:8081` and `http://localhost:3000/api/v1`; use your deployed HTTPS origins in production.

The API validates email configuration at startup. With both SMTP settings blank, email remains disabled and a warning is logged; a partial or malformed configuration prevents startup with a clear configuration error. The API does not contact the SMTP provider on startup. A Super Admin can open **Platform settings**, check configuration status, run **Verify SMTP connection**, and send a test message to an explicitly entered recipient. These actions are protected by Super Admin authentication, rate-limited, and audited without recording SMTP credentials or the recipient.

Email templates cover registration verification/review, owner invitation or existing-owner approval, password-reset messages, and subscription-status notifications. Subscription changes made in Super Admin notify an active school owner; a delivery failure is reported separately from the persisted subscription change. The password-reset template is implemented but EDUX does not currently expose a password-reset workflow or endpoint, so it is not sent automatically. If registration email delivery is unavailable, the API reports that the registration was saved and routes the applicant to its status page so verification can be retried; it does not claim that an email was sent. Super Admin can resend an owner invitation.

On Windows, configure the local API environment and restart the API:

```powershell
Set-Location C:\xampp\htdocs\edux\apps\api
notepad .env
```

Set these values in the file, replacing the example host, addresses, and credential locally:

```dotenv
EDUX_PUBLIC_URL="http://localhost:8081"
EDUX_API_PUBLIC_URL="http://localhost:3000/api/v1"
SMTP_URL="smtps://URL_ENCODED_ACCOUNT:URL_ENCODED_APP_PASSWORD@smtp.example.com:465"
EMAIL_FROM="EDUX <verified-sender@example.com>"
```

For Gmail, use `smtp.gmail.com:465` with `smtps://` and a Google app password. URL-encode reserved characters in both the SMTP username and password. Save the file, then run `npm run start:dev` from `apps/api`. Sign in to `http://localhost:8081/super-admin`, open **Platform settings**, verify the SMTP connection, and send a test message to an address you control. The API routes are `POST /api/v1/super-admin/email/verify` and `POST /api/v1/super-admin/email/test`; both require a Super Admin bearer token. No migration is required for these changes.

The school owner opens **School dashboard → Website integration** to copy the hosted sign-in URL or the generated widget snippet. The widget uses only a public school identifier, displays the school's name and optional HTTPS logo, and links to EDUX-hosted student, teacher and admin sign-in entry points. It does not collect passwords. In WordPress, paste the snippet into a Custom HTML block; for other sites, paste it into the page body. The browser then requests public branding from the API. Only HTTPS origins belonging to a DNS-verified and Super Admin-approved school domain are dynamically allowed by CORS.

Custom domains require an eligible subscription package, a DNS TXT record named `_edux-verification.<domain>`, a successful DNS check, and Super Admin approval. An identifier or unverified domain only resolves public school identity; it never grants access to private school data. Protected APIs still require a matching school membership and school-scoped JWT.

### `/edux` reverse-proxy integration

JavaScript alone cannot reserve a path on a school's website. The school must control the domain, use HTTPS, add and verify the domain in EDUX, and configure its web server to proxy `/edux` and the school's EDUX slug path to the Expo web app. Reserve `/<school-slug>/` for EDUX so it does not conflict with existing website routes. The Expo app's built asset paths must also be routed to the same frontend deployment.

Example Apache virtual-host configuration (enable `mod_proxy`, `mod_proxy_http`, `mod_headers`, and TLS):

```apache
ProxyPreserveHost On
RequestHeader set X-Forwarded-Proto "https"
RequestHeader set X-Forwarded-For "%{REMOTE_ADDR}s"

ProxyPass        /edux http://127.0.0.1:8081/edux
ProxyPassReverse /edux http://127.0.0.1:8081/edux
ProxyPass        /prime-college/ http://127.0.0.1:8081/prime-college/
ProxyPassReverse /prime-college/ http://127.0.0.1:8081/prime-college/
ProxyPass        /_expo/ http://127.0.0.1:8081/_expo/
ProxyPassReverse /_expo/ http://127.0.0.1:8081/_expo/
```

Replace `prime-college` with the actual EDUX slug and add any static asset prefix used by the deployed Expo web build. Keep the TLS virtual host in front of this configuration; do not expose the frontend development server publicly.

Example Nginx server configuration:

```nginx
location = /edux {
    proxy_pass http://127.0.0.1:8081/edux;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $remote_addr;
}

location ^~ /prime-college/ {
    proxy_pass http://127.0.0.1:8081/prime-college/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $remote_addr;
}

location ^~ /_expo/ {
    proxy_pass http://127.0.0.1:8081/_expo/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Use a valid HTTPS certificate at the school's proxy and at EDUX's public app/API endpoints. The current client authenticates with short-lived bearer tokens in browser session storage; it does not use authentication cookies, so no cookie-domain rewrite is required. Preserve the `Authorization` header on proxied API requests. If DNS verification succeeds but connection tests fail, check the TXT record name/value, domain approval, TLS certificate, CORS origin and proxy routing for `/edux`, the school slug and Expo assets. If reverse-proxy setup is not available, use the hosted portal link or the embed widget instead.

Key APIs include `POST /api/v1/school-registrations`, `POST /api/v1/school-registrations/verify-email`, `GET /api/v1/school-registrations/:id/status`, `GET /api/v1/schools/:schoolSlug/website-integration`, and Super Admin school-registration/domain endpoints. Migration `20261204000000_school_registration_integrations` is applied to the configured EDUX database. For future changes, inspect migration SQL and run `npx prisma migrate status` before deployment; use `npm run prisma:deploy` to apply reviewed pending migrations. Never use `prisma migrate reset` on production data.

## Billing and external integrations

Subscription plans, periods, payment attempts, and provider interfaces are designed to be extendable. Live eSewa/Khalti checkout and webhook verification require the school's merchant account, current provider documentation, callback URLs, and secret configuration; they must not be simulated or enabled with placeholder credentials. EMIS integration should use a documented, authenticated API rather than direct database sharing. Staff invitations and a UI for assigning custom per-person permissions are still needed before the school can manage accounts end-to-end.

## Security status

This is an early development foundation, not a production-ready or audited school SaaS. Admissions review, full grade/fee/library workflows, owner provisioning, offline sync, automated backups, email delivery, and live billing remain incomplete. Before real student data is used, complete security and privacy reviews, production secrets management, TLS, backups and restore tests, monitoring, data-retention rules, incident response, and payment-provider verification. Avoid storing national identity documents unless the school has a lawful, necessary, and approved requirement.

## EDUX V2 upgrade status

The upgrade preserves the existing school, student, classroom, attendance, grade, library, fee, authentication, and tenant behavior.

| Area | Status |
|---|---|
| School tenancy and JWT membership isolation | Working |
| Student profiles, photos and configurable fields | Working |
| Classrooms, enrolment and teacher rosters | Working |
| Daily attendance | Working |
| Read-only student portal | Working |
| Permission-filtered CSV student export | Working |
| Dashboard metrics | Working |
| Genuine permission-filtered `.xlsx` student export | Implemented and tested |
| `.xlsx`/`.csv` import preview and student import confirmation | Implemented; test coverage limited |
| Visitor registration and exit | Implemented |
| Support ticket creation and listing | Implemented |
| Examination setup | Implemented |
| Configurable automation records | Implemented; execution scheduler not yet implemented |
| Communication message history | Implemented; no provider delivery without credentials |
| Cashier sessions, allocations and reversals | Schema available; workflows need more UI/API work |
| Backup, restore and migration history | Schema available; storage and restore execution need production integration |
| PDF and thermal document center | Not implemented |
| Live email, SMS, WhatsApp and push delivery | Requires external provider credentials |
| Live eSewa/Khalti checkout | Requires school merchant credentials |
| Global Super Admin dashboard, session protection and audit trail | Implemented; requires the Super Admin migration and seed |

### Upgrade APIs

- `GET /api/v1/schools/:schoolSlug/data/exports/students.xlsx`
- `POST /api/v1/schools/:schoolSlug/data/imports/preview`
- `POST /api/v1/schools/:schoolSlug/data/imports/:importId/confirm`
- `GET /api/v1/schools/:schoolSlug/data/imports`
- `/reception/visitors`
- `/operations/tickets`
- `/academics/examinations`
- `/automation`
- `/communications`

All routes retain JWT authentication, verified membership, permission checks, where applicable subscription guards, and tenant scoping.

### Windows upgrade migration

```powershell
cd apps/api
npm install
npm run prisma:generate
npm run prisma:deploy
```

Live backups, restore execution, provider delivery, and financial posting require staged testing and credentials before production use.
