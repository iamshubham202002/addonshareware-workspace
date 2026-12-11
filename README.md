# EventCraft — Event Management & Registration Platform

A full-stack web application where organizations sign up, create events, build custom no-code landing pages, design dynamic registration forms, manage free ticket categories with capacity limits, and track participants with QR passes and CSV exports.

Built for the **Addon Shareware Private Limited** hiring assignment.

---

## Tech Stack & Design Rationale

| Layer | Choice | Why |
|---|---|---|
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS v4 | Fast HMR, strict component typing, clean responsive utilities, and zero-bloat SPA routing via `react-router-dom`. |
| **Drag & Drop** | `@dnd-kit/core` + `@dnd-kit/sortable` | Accessible, lightweight drag-and-drop section reordering alongside keyboard/click up-down controls. |
| **QR Codes** | `qrcode` (server) & `qrcode.react` (client) | Generates verifiable entry QR passes on confirmation emails, confirmation screen, and downloadable PNG cards. |
| **Backend** | Node.js + Express + TypeScript + Zod | Explicit REST endpoints, clean middleware pipeline for JWT auth & Multer uploads, and shared server-side validation. |
| **Database & ORM** | Prisma ORM + PostgreSQL | A relational database fits the organization, event, ticket, and registration relationships. Prisma transactions keep registration capacity checks atomic; PostgreSQL can be hosted separately from the API service. |
| **Email** | Nodemailer | Supports real SMTP (`Gmail`, `Resend`, `SendGrid`, `Mailtrap`) via `.env`, and automatically falls back to an Ethereal sandbox / console preview when SMTP credentials are omitted. |
| **File Storage** | Local Disk (`server/uploads/` via Multer) | Zero external cloud account setup required; serves uploaded logos, banners, speaker photos, and participant documents via `/uploads/*`. |
| **Testing** | Vitest + Supertest | Tests authentication, server-side tenant isolation, dynamic form validation, seat capacity enforcement, CSV export, and admin moderation. |

---

## Database Schema & ER Diagram

```mermaid
erDiagram
    Organization ||--o{ Event : creates
    Event ||--o{ TicketCategory : offers
    Event ||--o{ Registration : collects
    Event ||--o{ EventReport : receives
    TicketCategory ||--o{ Registration : categorizes

    Organization {
        string id PK
        string name
        string email UK
        string phone
        string passwordHash
        string logoUrl
        string description
        boolean isActive
        datetime createdAt
    }

    AdminUser {
        string id PK
        string name
        string email UK
        string passwordHash
        datetime createdAt
    }

    Event {
        string id PK
        string organizationId FK
        string slug UK
        string name
        string description
        string category
        datetime eventDate
        string startTime
        string endTime
        string mode
        string venue
        string organizerDetails
        string contactEmail
        string contactPhone
        string bannerUrl
        string logoUrl
        string galleryImages
        string promoVideoUrl
        string status
        string takenDownReason
        int maxCapacity
        datetime registrationStart
        datetime registrationEnd
        string landingPageConfig
        string formSchema
    }

    TicketCategory {
        string id PK
        string eventId FK
        string name
        string description
        int quantity
        int sortOrder
    }

    Registration {
        string id PK
        string registrationCode UK
        string eventId FK
        string ticketCategoryId FK
        string participantName
        string participantEmail
        string participantPhone
        string formData
        string uploadedFiles
        string qrPayload
        string emailStatus
        string emailPreviewUrl
        datetime createdAt
    }

    EventReport {
        string id PK
        string eventId FK
        string reporterEmail
        string reason
        string status
        datetime createdAt
    }
```

---

## Local Setup Steps

### Prerequisites
- Node.js **v20+** (tested on Node v26.14.0)
- npm **v10+**
- PostgreSQL, either locally or through a hosted provider

### 1. Configure Environment Variables
Copy `.env.example` to `server/.env` and set `DATABASE_URL` to your PostgreSQL connection string:
```bash
cp .env.example server/.env
```
For a free deployment, use a hosted PostgreSQL provider and set the same connection string as the Render `DATABASE_URL` environment variable. The database is independent of Render's local filesystem, so it does not require a Render disk.
> Leave `SMTP_HOST` empty to use the built-in Ethereal sandbox preview, or fill in your Gmail/Mailtrap/Resend SMTP credentials.

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Push Database Schema & Seed Demo Data
```bash
npm run db:push
npm run db:seed
```

### 4. Run Development Servers
```bash
npm run dev
```
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5000
- **Sample Live Event**: http://localhost:5173/event/techfest-2027

### 5. Run Automated Tests & Production Build
```bash
npm test
npm run build
```

---

## Test Credentials

### Organization Account (Demo)
- **Login URL**: http://localhost:5173/login
- **Email**: `demo@techsphere.org`
- **Password**: `Password@123`

### Platform Admin Account (Bonus Module 10)
- **Login URL**: http://localhost:5173/admin/login
- **Email**: `admin@eventcraft.local`
- **Password**: `Admin@12345`

---

## Features Completed

### Core Modules (1–9) & UI/UX (11)
1. **Organization Registration & Authentication**: Sign-up with name, email, phone, password (hashed via `bcryptjs`), logo upload, and description; JWT cookie + Bearer token auth; strict server-side `organizationId` enforcement on every organization/event/registration endpoint.
2. **Organization Dashboard**: Live summary cards (total events, active events, total registrations), upcoming & past event lists, recent registrations feed, and quick create action.
3. **Event Creation**: Step-by-step creation wizard with basic details, format (`OFFLINE` / `ONLINE` / `HYBRID`), contact info, event banner & logo uploads.
4. **Landing Page Builder**:
   - **3 Layout Templates**: `Modern Hero`, `Editorial Split`, `Minimal Conference`.
   - Editable hero headings, subheading, CTA text, highlights, and custom banner uploads.
   - **7 Configurable Sections**: About the Event, Event Schedule, Speakers / Guests, Sponsors, Venue Details, FAQs, Contact Information.
   - Add, remove, toggle visibility, and reorder sections with **both up/down buttons and drag-and-drop**.
   - Color palettes + custom color pickers, 5 Google Fonts, corner radius styles, and toggleable countdown/video/gallery.
   - Live interactive side-by-side preview + full-screen preview modal before publishing.
5. **Dynamic Registration Form Builder**:
   - Quick-add presets (`College / University`, `Course / Branch`, `Year of Study`, `Company`, `Designation`, `Age`, `Gender`, `Address`, `Resume / ID Proof`).
   - All **10 field types**: Short Text, Long Text, Email, Phone, Number, Dropdown, Radio, Checkbox, Date, and File Upload.
   - Mandatory/optional toggle, custom options editor, and client + server validation.
6. **Ticket Categories & Capacity**: Multiple free ticket categories (`General`, `Student Pass`, `VIP`, etc.), per-category quantity, event-wide `maxCapacity`, registration start/end window, live remaining seats, and atomic server-side cutoff when full or expired.
7. **Publishing & Public Link**: Unique readable `/event/:slug` URLs with collision handling, unauthenticated visitor access, publish/unpublish/close controls.
8. **Participant Registration**: Stores all dynamic fields & uploaded files, generates unique `REG-YYYY-XXXXXX` ID, stores selected category, displays confirmation screen, and sends confirmation email via Nodemailer.
9. **Event Management Dashboard**: Per-event stats, category breakdown, participant search (name/email/phone/ID), filters (ticket category & date range), full submission detail modal, CSV export, and full event actions (edit details, landing page, form, tickets, close/reopen, publish/unpublish, cancel, delete).
10. **UI/UX (Module 11)**: Responsive mobile/tablet/desktop layouts, loading skeletons, empty states, clear client/server validation messages.

### Bonus Items Completed
- **Multiple Event Images & Promotional Video Link** (YouTube/Vimeo embed or direct MP4).
- **3 Landing Page Templates** + **Drag-and-Drop Section Reordering**.
- **File Upload Field Type** in Dynamic Registration Form + **Custom Validation Rules** (`minLength`/`maxLength`, `min`/`max` number range).
- **Downloadable QR Ticket** (PNG download + print/PDF pass) on registration confirmation.
- **Registrations-Over-Time Chart** on Event Management Dashboard.
- **Admin Panel (Module 10)**: Separate admin login, platform-wide metrics, activate/deactivate organizations, visitor event reporting & admin takedown/restore controls.
- **Automated Test Suite** (Vitest + Supertest).

### Features Skipped & Known Issues
- **Skipped**: None of the Core or listed Bonus modules were skipped.
- **Known Issues / Trade-offs**:
  - Uploaded files use local filesystem storage (`server/uploads/` locally and `/tmp/uploads` on the free Render deployment), so they may disappear after a restart or redeploy. Use persistent storage or a cloud file service such as S3/Cloudinary for durable uploads.
  - Existing data in the previous local SQLite database is not copied automatically to PostgreSQL.

---

## Assumptions Made
1. **Free Events Only**: No payment gateway or pricing fields are included; ticket categories control eligibility/perks and seat allocation.
2. **Primary Attendee Indexing**: When an organization builds a custom registration form, the backend heuristically extracts the participant's primary name, email, and phone from fields matching `email`, `phone`, or `name` labels for dashboard search and confirmation emails, while storing **every** submitted field inside `Registration.formData`.
3. **Capacity Cap Precedence**: Overall remaining seats for a ticket category on the public page are capped at `min(categoryQuantity - categoryRegistrations, eventMaxCapacity - totalEventRegistrations)` so total registrations never exceed `maxCapacity`.
4. **Email Sandbox Fallback**: If no `SMTP_HOST` is configured in `.env`, Nodemailer uses Ethereal test accounts (returning a preview URL on the confirmation screen) or logs gracefully when offline so registration flows never fail locally.
